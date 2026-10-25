# ReachInbox Email Scheduler

A production-style email scheduling service and dashboard. Users log in with Google, upload a list of leads,
and schedule emails for a future time. Sending is done by BullMQ delayed jobs on Redis (no cron anywhere),
through Ethereal fake SMTP, with per-sender hourly rate limiting, worker concurrency, idempotent sends,
and full restart persistence.

## Live Demo & Video

- **Live link:** Not deployed (runs locally with Docker, see [How to Run](#how-to-run))
- **Demo Video:** [Watch Walkthrough on Google Drive (Under 5 mins)](https://drive.google.com/file/d/19ccUnzoBSHblUtZxX0DMavmGHWAx0xQg/view?usp=sharing)

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Structure](#project-structure)
3. [How to Run](#how-to-run)
4. [Ethereal Email & Environment Variables](#ethereal-email--environment-variables)
5. [Architecture Overview](#architecture-overview)
6. [Data Model](#data-model)
7. [API Endpoints](#api-endpoints)
8. [Testing the Key Scenarios](#testing-the-key-scenarios)
9. [Feature Checklist](#feature-checklist)
10. [Assumptions, Shortcuts & Trade-offs](#assumptions-shortcuts--trade-offs)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | TypeScript, Node.js 20+, Express 5 |
| Queue | BullMQ on Redis 7 (AOF persistence enabled) |
| Database | PostgreSQL 16 with Prisma ORM |
| SMTP | Ethereal Email (fake SMTP) through Nodemailer |
| Validation | Zod |
| Auth | Google OAuth 2.0 (`google-auth-library`), session JWT in an httpOnly cookie |
| Logging | Pino |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Sonner (toasts) |
| Testing | Vitest (backend and frontend) |
| Infra | Docker Compose (Postgres and Redis) |

---

## Project Structure

```
reachinbox-scheduler/
├── docker-compose.yml            # Postgres 16 + Redis 7 (AOF), volumes, health checks
├── README.md
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma         # users, senders, email_batches, emails
│   │   └── migrations/
│   ├── src/
│   │   ├── index.ts              # API entry: dependency checks, listen, graceful shutdown
│   │   ├── app.ts                # Express app factory (helmet, cors, routes, error handling)
│   │   ├── config/               # env.ts (Zod-validated config), constants.ts
│   │   ├── api/
│   │   │   ├── routes/           # auth, health, schedule.routes.ts
│   │   │   ├── controllers/      # HTTP only: parse, call service, shape response
│   │   │   ├── middlewares/      # authenticate, errorHandler, notFound
│   │   │   └── validators/       # Zod schemas (schedule payload, pagination)
│   │   ├── services/             # business logic (auth, scheduler, email, sender, mailer, health)
│   │   ├── repositories/         # all database access (the only layer that uses Prisma)
│   │   ├── queue/
│   │   │   ├── queue.ts          # BullMQ queue + chunked addBulk
│   │   │   ├── processor.ts      # job logic: claim, rate limit, send, record
│   │   │   └── worker.ts         # worker process entry (concurrency, limiter, shutdown)
│   │   ├── rateLimiter/
│   │   │   └── hourlyLimiter.ts  # Redis-backed per-sender window counters
│   │   ├── db/client.ts          # Prisma singleton
│   │   ├── lib/                  # logger, errors, redis, jwt, cookies, chunk, schedule helpers
│   │   ├── scripts/              # seedSenders.ts, reconcile.ts
│   │   └── types/
│   ├── tests/                    # jwt, schedule validation, atomic claim, hourly limiter
│   ├── requests.http             # ready-made API requests
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── app/                  # App (routes) and Providers
    │   ├── pages/                # LoginPage, EmailsPage, ComposePage
    │   ├── components/
    │   │   ├── ui/               # Button, Input, Textarea, Avatar, Skeleton, EmptyState, ErrorState, Spinner
    │   │   ├── layout/           # DashboardLayout, Sidebar, UserMenu
    │   │   ├── EmailTable.tsx    # one reusable table for both tabs
    │   │   ├── StatusBadge.tsx
    │   │   └── Pagination.tsx
    │   ├── features/
    │   │   ├── auth/             # AuthProvider, useAuth, ProtectedRoute
    │   │   ├── emails/           # useEmails hooks, table column definitions
    │   │   └── compose/          # LeadsField, SendLaterPopover, validation, useLeads
    │   ├── lib/                  # api.ts (typed API client), queryClient.ts
    │   ├── types/                # email.ts, user.ts, table.ts
    │   └── utils/                # csv parsing, dates, hooks
    └── .env.example
```

The backend is layered as **routes → controllers → services → repositories**. Controllers never touch the
database, services never touch `req`/`res`, and Prisma is used only in repositories.

---

## How to Run

### Prerequisites

- Node.js 20 or newer
- Docker (for Postgres and Redis)
- A Google Cloud OAuth client (see below)

### 1. Start Redis and PostgreSQL

```bash
docker compose up -d
docker compose ps        # both services should be "healthy"
```

Redis runs with `appendonly yes` and `noeviction` (required so queued jobs survive restarts and are never evicted).

### 2. Backend API

```bash
cd backend
cp .env.example .env            # then fill in JWT_SECRET and the Google credentials
npm install
npx prisma migrate deploy       # creates the tables
npm run seed:senders -- 3       # creates 3 Ethereal sender accounts (needs internet)
npm run dev                     # API on http://localhost:4000
```

Generate a JWT secret with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### 3. BullMQ Worker (separate process)

```bash
cd backend
npm run worker
```

The worker is intentionally a **separate process** from the API so it can be scaled and restarted
independently. You can run several workers at once; the rate limit and idempotency guarantees hold across all of
them. On boot it logs its configuration and the number of pending jobs.

### 4. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

In development the Vite dev server proxies `/api` to `http://localhost:4000`, so the browser sees a single origin
and the session cookie works without extra CORS configuration.

### Production build (optional)

```bash
cd backend && npm run build && npm start         # API
cd backend && npm run start:worker               # worker
cd frontend && npm run build                     # static files in frontend/dist
```

### Google OAuth setup

1. In Google Cloud Console, create a project, then configure the **OAuth consent screen** (External).
2. Create **Credentials → OAuth client ID → Web application**.
3. Add the authorized redirect URI: `http://localhost:4000/api/auth/google/callback`
4. Put the client ID and secret into `backend/.env`.
5. While the consent screen is in *Testing* mode, add every account that needs to log in (including reviewers) under
   **Test users**.

Login is real Google OAuth; there is no mock login and no demo bypass.

---

## Ethereal Email & Environment Variables

[Ethereal](https://ethereal.email) is a fake SMTP service: messages are accepted but never delivered to real inboxes.

`npm run seed:senders -- <count>` calls `nodemailer.createTestAccount()` for each missing sender and stores the
account in the `senders` table. The command is idempotent (it only creates what is missing). Passwords are never logged.

**Seeded sender accounts used in this submission:**

- `<ethereal-sender-1@ethereal.email>`
- `<ethereal-sender-2@ethereal.email>`
- `<ethereal-sender-3@ethereal.email>`

Emails are assigned to senders round-robin, which demonstrates multi-sender support. To view a sent message,
click **Preview** in the Sent tab (it opens the Ethereal message URL), or sign in at ethereal.email with a sender's
credentials.

### Backend environment variables (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `4000` | API port |
| `FRONTEND_URL` | `http://localhost:5173` | CORS origin and post-login redirect target |
| `DATABASE_URL` | local Docker Postgres | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `JWT_SECRET` | none (min 32 chars) | Signs session JWTs |
| `SESSION_TTL_SECONDS` | `604800` (7 days) | Session lifetime (cookie and JWT) |
| `GOOGLE_CLIENT_ID` | none | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | none | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | `http://localhost:4000/api/auth/google/callback` | Must exactly match the Google console entry |
| `WORKER_CONCURRENCY` | `5` | Parallel jobs per worker process |
| `MIN_DELAY_BETWEEN_EMAILS_MS` | `2000` | Minimum gap between any two sends (BullMQ limiter) |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | `200` | Per-sender hourly cap |
| `RATE_LIMIT_WINDOW_MS` | `3600000` (1 hour) | Rate-limit window length (shortened only to demo rescheduling) |

All values are validated by Zod at startup. The process exits with a readable error if anything is missing or invalid.
Only `.env.example` files are committed.

### Frontend environment variables (`frontend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `/api` | API base URL. Keep `/api` in dev (proxied); use the full API URL when deployed |

### Delay, concurrency and limits chosen

- **Minimum delay between sends: 2000 ms** (`MIN_DELAY_BETWEEN_EMAILS_MS`)
- **Worker concurrency: 5** (`WORKER_CONCURRENCY`)
- **Hourly limit: 200 per sender** (`MAX_EMAILS_PER_HOUR_PER_SENDER`), further capped by the per-batch hourly limit entered in the UI

---

## Architecture Overview

```
┌──────────────┐  httpOnly cookie  ┌────────────────────────────────────┐
│  React SPA   │ ────────────────► │  API process (Express)             │
│ (Vite + TS)  │ ◄──────────────── │  routes → controllers → services   │
└──────────────┘                   └──────┬──────────────────┬──────────┘
                                          │ 1. one transaction│ 2. addBulk (delayed jobs)
                                          ▼                   ▼
                                   ┌────────────┐      ┌────────────┐
                                   │ PostgreSQL │      │   Redis    │ AOF on
                                   │ source of  │      │ BullMQ +   │
                                   │ truth      │      │ rate keys  │
                                   └─────▲──────┘      └─────┬──────┘
                                         │ 4. record result   │ 3. job becomes due
                                   ┌─────┴────────────────────▼─────┐
                                   │  Worker process(es) (BullMQ)   │ ──► Ethereal SMTP
                                   │  claim → rate limit → send     │
                                   └────────────────────────────────┘
```

**Principle:** PostgreSQL is the source of truth for what should be sent and what happened. Redis is the clock:
it holds delayed jobs and the rate-limit counters.

### How Scheduling Works

`POST /api/emails/schedule` validates the incoming payload (Zod), deduplicates recipients, assigns senders round-robin
across the available sender accounts, and computes each send timestamp as `startTime + i × delayBetweenMs`.
In a single PostgreSQL transaction it commits the batch record alongside one `emails` row per recipient.
Only after the transaction commits does it call `queue.addBulk` (in chunks of 500) with `jobId = email.id` and
`delay = sendAt - now`. The API responds with `202 Accepted` immediately and never blocks on SMTP.

There is no `cron` and no `setInterval` anywhere in the scheduling path. Jobs wait directly in Redis as BullMQ delayed
jobs until their target timestamp arrives. (The frontend polls the list endpoints every 5 seconds purely to refresh the
UI; that is not scheduling.)

Sender assignment uses an atomic Redis `INCRBY` counter, so concurrent requests (even across several API instances) get
distinct round-robin positions.

### How Restart Persistence Works

PostgreSQL holds email status, while Redis (with AOF enabled) holds queued and delayed jobs. When a worker or the API
restarts or crashes, it simply reconnects, and BullMQ resumes the waiting jobs. Jobs are **not** re-seeded or polled from
the database on boot, which is what prevents duplicates.

`npm run reconcile` is a manual recovery tool for the edge case where the database commit succeeded but queue insertion
failed (for example, the process died between the two steps). It only adds jobs that are missing from the queue
(`--dry-run` shows what it would do) and cannot produce duplicate sends because it reuses the same `jobId`.
Rows stuck in `processing` are reported, not auto-resent, since they may already have reached SMTP.

If queue insertion fails during a schedule request, the batch is marked `failed` ("could not be queued") and the API
returns `503`, so rows never stay `scheduled` without jobs.

### Idempotency & Crash Recovery

1. **Queue deduplication (`jobId = email.id`):** BullMQ ignores a second add for the same email ID. Finished jobs are
   kept for 24 hours so their IDs keep deduplicating.
2. **Atomic row claim:** the worker runs
   `UPDATE emails SET status='processing', locked_at=now() WHERE id=? AND (status='scheduled' OR (status='processing' AND locked_at < stale))`.
   Postgres row-locks the update, so when two workers race exactly one gets `count = 1`. A count of `0` means "already
   handled or owned by someone else", and the job is skipped. This is safe even if two workers receive the same job.
3. **Deterministic Message-ID:** outgoing mail uses `<emailId@scheduler.local>`, so any rare duplicate is recognisable.
4. **Stalled job recovery:** if a worker dies mid-job, BullMQ re-queues the job after the 30 s lock expires. A stale-lock
   threshold (25 s, deliberately below the BullMQ lock) lets the recovering worker re-claim the abandoned row, while a
   live job can never be re-claimed.
5. **Status guards:** every state change is conditioned on `status = 'processing'`, so a late or duplicate update can't
   overwrite a finished row.

Status flow: `scheduled → processing → sent | failed`. On a retryable error the claim is released
(`processing → scheduled`) so the BullMQ retry can claim it again.

### How Rate Limiting Works

Limits are enforced **per sender, per time window** using the Redis key `rate:{senderId}:{windowIndex}`
(`windowIndex = floor(now / RATE_LIMIT_WINDOW_MS)`). An atomic Lua script runs `INCR`, sets a padded TTL on the first hit,
and immediately `DECR`s if the quota is exceeded, so rejected attempts never consume capacity. The effective cap is
`min(batch.hourlyLimit, MAX_EMAILS_PER_HOUR_PER_SENDER)`.

When a sender's quota is reached:

- The job is **not** failed or dropped.
- The worker does **not** sleep or loop; it returns the worker slot immediately.
- A second Redis counter (`rate:resched:{sender}:{window}`) assigns the job a position in a queue of overflow jobs. Each
  future window holds `limit` jobs, spaced by `MIN_DELAY_BETWEEN_EMAILS_MS`. Earlier overflow jobs get earlier slots, which
  preserves ordering as far as possible and avoids every bounced job waking up each hour to bounce again.
- The email's `scheduled_at` is updated, the claim is released, and the job is moved with
  `job.moveToDelayed(slot, token)` followed by `throw new DelayedError()` (so BullMQ treats it as rescheduled, not
  completed or failed).

Because the counters and delayed sets live in Redis, the limit holds across any number of parallel worker processes.
If a send fails after a slot was acquired, the slot is refunded.

### Concurrency & Global Delay

- `WORKER_CONCURRENCY` (default `5`) controls parallel jobs per worker process. This is safe because of the atomic claim
  and the Redis-based counters.
- The global minimum gap between sends is the BullMQ worker limiter `{ max: 1, duration: MIN_DELAY_BETWEEN_EMAILS_MS }`
  (default **2000 ms**), stored in Redis so it applies across all workers.
- Transient SMTP failures retry 3 times with exponential backoff (30 s, then 60 s). Permanent SMTP 5xx errors fail
  immediately. The final failure is stored in `failure_reason` and shown in the UI.
- Each SMTP transport has connection, greeting and socket timeouts, so a hung connection can't pin a worker slot.

### Behavior Under Load (1000+ Emails)

The API inserts rows in chunks of 1000 and enqueues jobs in chunks of 500, responding within seconds regardless of
batch size (max 5000 recipients per request). Workers drain jobs respecting the global minimum delay
(at most 1 send per 2 seconds).

*Example:* 1000 emails with a limit of 200 per hour per sender:

- With 1 sender: `1000 / 200 = 5 hours`.
- With 3 senders: `1000 / 600 ≈ 1.67 hours`.

Jobs over the limit are staggered into upcoming windows, never dropped. Nothing is held in memory by the worker.

### Authentication Flow

1. `GET /api/auth/google` sets a random single-use `state` cookie and redirects to Google.
2. Google redirects to `/api/auth/google/callback?code=…&state=…`.
3. The API checks `state` against the cookie (CSRF protection, timing-safe compare), exchanges the code server-side,
   and verifies the ID token (signature, expiry, audience, verified email).
4. The user is upserted by Google's stable `sub`; the API signs its own HS256 JWT and sets it in an **httpOnly** cookie
   (`sameSite=lax`, `secure` in production), then redirects to the dashboard.
5. Protected routes use the `authenticate` middleware, which returns `401` with the standard error body when the
   cookie is missing, invalid or expired. The frontend redirects to the login page on a 401.

### Time Zones

All timestamps are stored in UTC (`timestamptz`). The UI renders them in the viewer's local time.

---

## Data Model

| Table | Key columns |
|---|---|
| `users` | `id`, `google_id` (unique), `email` (unique), `name`, `avatar_url` |
| `senders` | `id`, `email` (unique), `smtp_host`, `smtp_port`, `smtp_user`, `smtp_pass`, `is_active` |
| `email_batches` | `id`, `user_id`, `subject`, `body`, `start_time`, `delay_between_ms`, `hourly_limit`, `total_count` |
| `emails` | `id` (also the BullMQ `jobId`), `batch_id`, `user_id`, `sender_id`, `recipient`, `scheduled_at`, `sent_at`, `status` (`scheduled`, `processing`, `sent`, `failed`), `attempts`, `locked_at`, `failure_reason`, `message_id`, `preview_url` |

Subject and body live on the batch so a 1000-recipient batch doesn't store the same text 1000 times.
Indexes: `(user_id, status, scheduled_at)` for the dashboard lists and `(status, scheduled_at)` for recovery.
`UNIQUE (batch_id, recipient)` guards against the same recipient twice in a batch.

---

## API Endpoints

All `/api/emails/*` routes require the session cookie and return `401` otherwise. A ready-made request file
is in [`backend/requests.http`](backend/requests.http).

| Method | Route | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | no | Checks Postgres and Redis (200 `ok` or 503 `degraded`) |
| GET | `/api/auth/google` | no | Starts Google login (redirect) |
| GET | `/api/auth/google/callback` | no | OAuth callback, sets the session cookie, redirects to the dashboard |
| GET | `/api/auth/me` | yes | Current user |
| POST | `/api/auth/logout` | no | Clears the session cookie (204) |
| POST | `/api/emails/schedule` | yes | Create and enqueue a batch of scheduled emails (202) |
| GET | `/api/emails/scheduled?page=&limit=&q=` | yes | Emails with status `scheduled` or `processing`, soonest first |
| GET | `/api/emails/sent?page=&limit=&q=` | yes | Emails with status `sent` or `failed`, most recent first |

`page` defaults to 1, `limit` defaults to 20 (max 100), and `q` filters by recipient or subject (case-insensitive).

### `POST /api/emails/schedule`

Request:

```json
{
  "subject": "Quick intro",
  "body": "Hi there, ...",
  "emails": ["a@example.com", "b@example.com"],
  "startTime": "2026-10-26T10:00:00Z",
  "delayBetweenMs": 2000,
  "hourlyLimit": 50
}
```

Validation: subject 1–200 chars, body 1–100,000 chars, 1–5000 emails (trimmed, lowercased, validated, de-duplicated),
`startTime` not in the past (60 s grace for minute-precision pickers), `delayBetweenMs` 0–3,600,000,
`hourlyLimit` 1–10,000.

Response `202 Accepted`:

```json
{
  "batchId": "6f1c…",
  "scheduledCount": 2,
  "duplicatesRemoved": 0,
  "firstSendAt": "2026-10-26T10:00:00.000Z",
  "lastSendAt": "2026-10-26T10:00:02.000Z"
}
```

### List response (`GET /api/emails/scheduled` and `/sent`)

```json
{
  "data": [
    {
      "id": "…",
      "recipient": "a@example.com",
      "subject": "Quick intro",
      "preview": "Hi there, ...",
      "senderEmail": "…@ethereal.email",
      "status": "sent",
      "scheduledAt": "2026-10-26T10:00:00.000Z",
      "sentAt": "2026-10-26T10:00:01.482Z",
      "updatedAt": "2026-10-26T10:00:01.482Z",
      "failureReason": null,
      "previewUrl": "https://ethereal.email/message/…"
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### Error format

Every error uses one JSON shape with the correct status code:

```json
{ "error": "VALIDATION_ERROR", "message": "startTime: startTime cannot be in the past" }
```

| Status | `error` code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON` | bad input or malformed body |
| 401 | `UNAUTHORIZED` | missing, invalid or expired session |
| 404 | `NOT_FOUND` | unknown route |
| 413 | `PAYLOAD_TOO_LARGE` | request body over 2 MB |
| 500 | `INTERNAL_ERROR` | unexpected error (details are logged, not returned) |
| 503 | `NO_SENDERS_CONFIGURED`, `QUEUE_UNAVAILABLE` | no active sender, or the queue could not be reached |

---

## Testing the Key Scenarios

### Automated tests

```bash
cd backend  && npm test    # needs `docker compose up -d` (integration tests use local Postgres + Redis)
cd frontend && npm test
```

| Suite | What it proves |
|---|---|
| `backend/tests/claim.test.ts` | only one of 20 concurrent claims wins; stale locks are re-claimable, fresh locks are not; sent emails are never claimed |
| `backend/tests/hourlyLimiter.test.ts` | counter stays exact under 50 parallel callers; rejected attempts don't consume capacity; senders are counted separately; overflow slots are ordered |
| `backend/tests/schedule.test.ts` | send-time spacing, chunking, Zod validation (trim, lowercase, past start time) |
| `backend/tests/jwt.test.ts` | session token round-trip, forged and expired tokens rejected |
| `frontend/src/**/*.test.ts` | CSV parsing (invalid and duplicate counts), compose form validation |

### Restart persistence (stop → start → emails still send once)

1. Run the API, the worker and the frontend; log in.
2. Schedule 5 emails about 3 minutes in the future.
3. Stop the API and the worker (Ctrl+C).
4. Confirm the jobs are still in Redis: `docker exec scheduler-redis redis-cli ZCARD bull:email-queue:delayed` → `5`.
5. Start the API and the worker again. The worker's boot log shows the pending jobs.
6. At the scheduled time each email is sent exactly once. The Sent tab shows them, and no recipient appears twice:
   `docker exec scheduler-postgres psql -U scheduler -c "select recipient, count(*) from emails group by 1 having count(*) > 1"` returns no rows for the batch.

### Worker crash mid-send

Schedule 20 emails with delay 0, hard-kill the worker while it is sending (`kill -9`), then start it again. After the
30 s lock expires BullMQ re-delivers the abandoned jobs, the stale-lock claim recovers them, and every row ends up `sent`.

### Rate limiting and rescheduling under load

1. In `backend/.env` set `RATE_LIMIT_WINDOW_MS=60000` (1-minute windows for a quick demo), restart the worker.
2. In the UI schedule 12 emails with **Hourly Limit = 2**.
3. The worker logs `Hourly limit reached, rescheduled` with future `retryAt` values; the affected rows stay `scheduled` with
   later `scheduled_at` values. Nothing is dropped or failed.
4. Verify the cap held (no sender above 2 per minute):
   `select sender_id, date_trunc('minute', sent_at) m, count(*) from emails where status='sent' group by 1,2 order by 2;`
5. Start a second `npm run worker` and repeat: the cap and the no-duplicates guarantee still hold.
6. Remove the `RATE_LIMIT_WINDOW_MS` override afterwards.

### Recovery tool

```bash
cd backend && npm run reconcile -- --dry-run    # reports orphaned rows; "orphans: 0" in a healthy system
```

---

## Feature Checklist

### Backend

- [x] Schedule API storing every email in PostgreSQL (Zod-validated, paginated and searchable list endpoints, 401 when logged out)
- [x] BullMQ delayed jobs on Redis for scheduling, **no cron, no node-cron, no agenda, no setInterval**
- [x] Multiple senders through Ethereal (3 seeded accounts, atomic round-robin assignment)
- [x] Restart persistence: delayed jobs survive restarts; no re-seeding; nothing restarts from scratch
- [x] Idempotency: `jobId = email.id`, atomic DB claim, status guards, deterministic Message-ID
- [x] Crash recovery for mid-send worker failures (lock expiry and stale-lock re-claim)
- [x] Worker concurrency from env (`WORKER_CONCURRENCY`)
- [x] Minimum delay between sends from env, documented (2000 ms), enforced through the BullMQ limiter in Redis
- [x] Hourly rate limit per sender from env, Redis-backed atomic counters, safe across multiple workers
- [x] Over-limit jobs rescheduled into future windows (ordered), never dropped, failed or busy-waited
- [x] Defined behavior for 1000+ emails (chunked insert and enqueue, immediate `202`)
- [x] Retries with exponential backoff; permanent failures stored with a reason
- [x] Worker runs as a separate process (`npm run worker`)
- [x] Graceful shutdown for API and worker; fail-fast startup when Postgres or Redis is down
- [x] Health endpoint, consistent JSON errors, pagination
- [x] Manual reconcile script for the "DB committed but enqueue failed" gap
- [x] Integration and unit tests for the claim, the limiter, validation and tokens

### Frontend

- [x] Real Google OAuth login (no mock), redirect to the dashboard, name/email/avatar shown, logout
- [x] Main dashboard with Scheduled and Sent tabs (with live counts), a Compose button, search and refresh, following the Figma layout
- [x] Compose New Email: subject, body, CSV/TXT lead upload with detected counts ("N valid emails found, N invalid skipped, N duplicates removed"), start time (Send Later popover), delay between emails, hourly limit, Schedule action calling the backend
- [x] Form validation: start time not in the past, delay ≥ 0, hourly limit ≥ 1, non-empty subject, body and recipients; Send button disabled while the request runs
- [x] Scheduled table: email, subject, scheduled time, status, with loading skeleton, empty and error states
- [x] Sent table: email, subject, sent time, status (sent/failed), Ethereal preview link, with loading, empty and error states
- [x] Auto-refreshing tables (5 s polling) so emails visibly move from Scheduled to Sent
- [x] Typed API client (`lib/api.ts`), typed responses (`types/`), reusable UI components, one shared `EmailTable`
- [x] Error handling with toasts; session expiry redirects to login; no mock or fake data is ever shown when the API fails

---

## Assumptions, Shortcuts & Trade-offs

### Delivery and queueing

- **At-least-once delivery over pure exactly-once.** There is an unavoidable window if an ungraceful crash happens between
  SMTP acceptance and the database write (exactly-once across SMTP and a database is impossible). It is mitigated by the
  atomic claim, status guards and a deterministic `Message-ID`. The status write is retried before giving up, and a
  row left `processing` after an accepted send is reported by `reconcile` rather than re-sent.
- **Fixed UTC window vs. sliding log.** Windows align to `floor(now / windowMs)`. This is simple and cheap in Redis (key TTLs)
  but permits a burst across a boundary (for example at `:59` and `:00`).
- **Global rate ceiling.** The shared `MIN_DELAY_BETWEEN_EMAILS_MS` limiter (2000 ms) caps the whole cluster at 1800
  emails per hour regardless of sender count. Per-sender spacing would be the production refinement.
- **Hourly limit is per sender.** The per-batch hourly limit is applied to each sender and capped by the env value, so with
  3 senders and a limit of 50, total throughput can reach 150 per hour.
- **Approximate rescheduling.** A rescheduled job that arrives at an already full window bounces again. That keeps
  correctness without any job loss, at the cost of a little extra work.
- **Reconcile is manual.** It never runs on boot, because blindly re-adding jobs from the database at startup is a classic
  source of duplicate sends.
- **DB and Redis can't commit atomically.** The database is written first. If enqueueing fails, the batch is marked failed;
  if the process dies between the two steps, `reconcile` repairs it.
- **Clock synchronization.** Lock staleness and window calculation assume the servers' clocks are roughly in sync (NTP).
- **Batch size cap** of 5000 recipients per request, with chunked inserts (1000) and chunked enqueues (500).
- **No `Idempotency-Key` on the schedule request.** Double-submit protection is the disabled Send button. A real system
  would accept an idempotency key.

### Security

- Sender SMTP passwords are stored in plaintext. They are disposable Ethereal accounts; a real system would encrypt them
  or use a secrets manager.
- Sessions are stateless JWTs, so logout clears the cookie but cannot revoke a token copied elsewhere before it expires
  (7 days). A real system would use short-lived tokens with refresh, or a revocation list.
- CSRF is covered by the OAuth `state` check and `sameSite=lax` cookies; there are no separate CSRF tokens. There is no
  rate limiting on the auth routes yet.
- When deploying the frontend and API on different sites, the cookie would need `sameSite=none; secure`, or both should sit
  under one parent domain.

### Frontend

- **Figma fidelity.** The dashboard, rows, compose page and Send Later popover follow the Figma. Elements intentionally left out:
  the email/password login form (the assignment requires real Google login only), the star, filter and attachment icons,
  the rich-text toolbar (the worker sends plain text), and the opened-email detail view (not part of the requirements).
  The "From" field shows "rotating across configured senders" because senders are assigned by the backend.
- User name, email and avatar are shown in the sidebar user card (as in the Figma) rather than in a separate top header; logout is in its dropdown.
- Tables refresh by polling every 5 seconds (no WebSockets or SSE).
- Search is a simple case-insensitive `ILIKE`; production would use a trigram or full-text index. The row preview loads each
  batch body for the current page only (page size 20); a stored preview column would be better at scale.
- Offset pagination is used; keyset pagination would scale better.
- The logo is a text placeholder in the UI.
- Not deployed; the project runs locally with Docker.

### Repository hygiene

- Only `.env.example` files are committed; `.env`, `node_modules`, `dist`, logs and Redis dumps are git-ignored.
- To check there is no cron-style scheduling anywhere:
  `grep -rniE "setInterval|node-cron|agenda|crontab" backend/src backend/package.json frontend/src frontend/package.json`
  (it should print nothing).

---

## Scripts Reference

### Backend (`backend/package.json`)

| Script | Purpose |
|---|---|
| `npm run dev` | API with hot reload |
| `npm run worker` | BullMQ worker with hot reload |
| `npm run build` / `npm start` / `npm run start:worker` | Production build and start (API, worker) |
| `npm run seed:senders -- <n>` | Create Ethereal sender accounts until `n` exist |
| `npm run reconcile [-- --dry-run]` | Re-enqueue emails missing from the queue (manual recovery) |
| `npm run db:migrate` / `db:deploy` / `db:generate` / `db:studio` | Prisma migrations, client generation, data browser |
| `npm run typecheck` / `lint` / `format` / `test` | Quality checks |

### Frontend (`frontend/package.json`)

| Script | Purpose |
|---|---|
| `npm run dev` | Vite dev server (port 5173, proxies `/api`) |
| `npm run build` | Type-check and production build |
| `npm run typecheck` / `lint` / `format` / `test` | Quality checks |