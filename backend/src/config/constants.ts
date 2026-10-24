export const SESSION_COOKIE_NAME = 'rb_session';
export const OAUTH_STATE_COOKIE_NAME = 'rb_oauth_state';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // user has 10 minutes to finish Google consent

export const EMAIL_QUEUE_NAME = 'email_queue';
export const SEND_EMAIL_JOB_NAME = 'send_email';

export const LIMITS = {
    MAX_RECEPIENTS_PER_BATCH: 5000,
    MAX_BODY_LENGTH: 100_000,
    MAX_DELAY_BETWEEN_MS: 3_600_000,
    MAX_HOURLY_LIMIT: 10_000,

    START_TIME_GRACE_MS: 60_000, // allow 1 minute grace period for start time
    ENQUEUE_CHUNK_SIZE: 500,
    DB_INSERT_CHUNK_SIZE: 1000,
} as const;

// BullMQ recovers a crashed worker's job only after its lock (30 s) expires. So when a
// recovered job re-runs, the DB lock is always older than lockDuration. STALE_LOCK_MS is
// slightly below it, so crash recovery can re-claim, while a live job never can.
export const LOCK_DURATION_MS = 30_000;
export const STALE_LOCK_MS = 25_000;
export const RETRY_BACKOFF_MS = 30_000; // SMTP retries after 30 s, then 60 s
