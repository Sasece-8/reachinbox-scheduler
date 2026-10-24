import {z} from 'zod';
import {LIMITS} from '../../config/constants';

const emailAddress = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const scheduleBodySchema = z.object({
    subject: z.string().trim().min(1, 'subject is required').max(200),
    body: z.string().trim().min(1, 'body is required').max(LIMITS.MAX_BODY_LENGTH),
    emails: z.array(emailAddress).min(1, 'at least one recipient is required').max(LIMITS.MAX_RECEPIENTS_PER_BATCH, `at most ${LIMITS.MAX_RECEPIENTS_PER_BATCH} recipients per batch`),
    startTime: z.coerce.date().refine((date) => date.getTime() >= Date.now() - LIMITS.START_TIME_GRACE_MS, {
        message: 'startTime cannot be in the past',
    }),
    delayBetweenMs: z.number().int().min(0).max(LIMITS.MAX_DELAY_BETWEEN_MS),
    hourlyLimit: z.number().int().min(1).max(LIMITS.MAX_HOURLY_LIMIT),
});

export type ScheduleBody = z.infer<typeof scheduleBodySchema>;
