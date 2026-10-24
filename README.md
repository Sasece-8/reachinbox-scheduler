## Architecture Overview

### How Scheduling Works
`POST /api/emails/schedule` validates the incoming payload (Zod), deduplicates recipients, assigns senders round-robin across available sender accounts, and computes each send timestamp as `startTime + i × delayBetweenMs`. In a single PostgreSQL transaction, it commits the batch record alongside one `emails` row per recipient. Only after transaction commit does it call `queue.addBulk` (in chunks of 500) with `jobId = email.id` and `delay = sendAt - now`. The API responds with `202 Accepted` immediately and never blocks on SMTP submission. There is no `cron` or `setInterval` anywhere in the architecture. Jobs wait directly in Redis as BullMQ delayed jobs until their target epoch timestamp arrives.

### How Restart Persistence Works
PostgreSQL is the single source of truth for email status, while Redis (with AOF enabled) holds queued and delayed jobs. When a worker restarts or crashes, it simply reconnects to Redis and resumes dispatching waiting jobs. We do not re-seed or poll jobs from the database on boot. The `npm run reconcile` CLI is a recovery tool for edge cases where a database commit succeeded but queue insertion failed; it only injects missing jobs and cannot produce duplicate sends.

### Idempotency & Crash Recovery
1. **Queue Deduplication (`jobId = email.id`):** BullMQ rejects duplicate queue additions for the same email ID.
2. **Atomic Row Claims:** Workers execute an atomic `UPDATE ... SET status='processing' WHERE id=? AND (status='scheduled' OR lock is stale)`. An update count of 0 causes the worker to safely skip the job, ensuring complete idempotency even under concurrent multi-worker delivery.
3. **Deterministic Message-ID:** Headers use `<emailId@scheduler.local>` so duplicate dispatches remain auditable downstream.
4. **Stalled Job Recovery:** BullMQ re-queues jobs if a worker abruptly dies before completing execution (lock duration: 30s). A stale-lock threshold (> 25s) allows recovering workers to reclaim abandoned rows.

### How Rate Limiting Works
Rate caps are enforced per sender, per time window using the Redis key `rate:{senderId}:{windowIndex}`. An atomic Lua script executes `INCR`, applies a padded TTL on the initial hit, and immediately rolls back via `DECR` if the quota is exceeded (preventing rejected attempts from consuming capacity). The effective cap is `min(batch.hourlyLimit, MAX_EMAILS_PER_HOUR_PER_SENDER)`.

When a sender's quota is reached:
- The job is not failed or dropped.
- The worker does not sleep or block the thread.
- `reserveNextWindowSlot` assigns the email a staggered slot in the next time window using BullMQ's `moveToDelayed(...)` and raises `DelayedError`.
- Because counters and delayed sets reside in Redis, rate limits hold across any number of parallel worker instances.

### Concurrency & Global Delay
- `WORKER_CONCURRENCY` (default `5`) controls parallel jobs per worker instance.
- Global inter-send delay uses the BullMQ worker-level limiter `{ max: 1, duration: MIN_DELAY_BETWEEN_EMAILS_MS }` (default **2000 ms**), synchronized across all workers via Redis.
- Transient SMTP failures retry 3 times with exponential backoff (30s, 60s). Permanent 5xx errors terminate immediately and record `failure_reason`.

### Scalability (1000+ Emails)
The API inserts rows in chunks of 1000 and enqueues jobs in batches of 500, responding in seconds. Workers drain jobs respecting the global minimum delay (≤ 1 send per 2 seconds).

*Example:* 1000 emails with a limit of 200/hour/sender:
- With 1 sender: `1000 / 200 = 5 hours`.
- With 3 senders: `1000 / 600 ≈ 1.67 hours`.
Any excess jobs are systematically staggered into upcoming windows without memory leaks or drops.

| Environment Variable | Default | Purpose |
|---|---|---|
| `WORKER_CONCURRENCY` | `5` | Parallel execution threads per worker process |
| `MIN_DELAY_BETWEEN_EMAILS_MS` | `2000` | Global minimum spacing between any two sends across the cluster |
| `MAX_EMAILS_PER_HOUR_PER_SENDER`| `200` | Upper bound for single-sender hourly capacity |
| `RATE_LIMIT_WINDOW_MS` | `3600000` | Sliding/fixed window interval in ms (shortened to 60000 for test runs) |

---

## Technical Trade-offs & Assumptions

- **At-Least-Once Delivery Over Pure Exactly-Once:** There is an unavoidable edge window if an ungraceful crash occurs between SMTP acceptance and the database write. This is mitigated by deterministic `Message-ID` headers and atomic claims.
- **Fixed UTC Window vs. Sliding Log:** Rate limit windows align to `floor(now / windowMs)` in UTC. While simpler and performant via Redis key TTLs, it permits bursts across the boundary (e.g., at `:59` and `:00`).
- **Global Rate Ceiling:** The global `MIN_DELAY_BETWEEN_EMAILS_MS` of 2000 ms enforces a hard cluster ceiling of 1800 emails/hour, regardless of sender count.
- **Approximate Rescheduling:** A rescheduled job that arrives to an already full window re-evaluates and bounces to the next available slot, preserving correctness without job loss.
- **Reconciliation Scope:** `npm run reconcile` detects stuck `processing` rows without blindly re-dispatching them, avoiding duplicates for emails that may have already reached SMTP.
- **Clock Synchronization:** Distributed locking and window calculation rely on system clocks being synchronized across nodes via NTP.
