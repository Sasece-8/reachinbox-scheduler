import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';

const MAX_REPORTED_ISSUES = 5;

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const message = err.issues
      .map((issue) =>
        issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
      )
      .join('; ');
    res.status(400).json({ error: 'VALIDATION_ERROR', message });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.code, message: err.message });
    return;
  }

  if (err instanceof ZodError) {
    const shown = err.issues
      .slice(0, MAX_REPORTED_ISSUES)
      .map((issue) => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message));
    const extra = err.issues.length - shown.length;
    const message = extra > 0 ? `${shown.join('; ')} (+${extra} more)` : shown.join('; ');
    res.status(400).json({ error: 'VALIDATION_ERROR', message });
    return;
  }

  // body parser failures (malformed JSON, large payloads)
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'INVALID_JSON', message: 'Request body is not valid JSON' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' });
    return;
  }

  // if there is an unknown error, log it and tell the client something went wrong nothing internal
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Something went wrong' });
};
