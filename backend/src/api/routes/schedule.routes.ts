import { Router } from 'express';
import { getScheduledEmails, getSentEmails, scheduleEmails } from '../controllers/email.controller';
import { authenticate } from '../middlewares/authenticate';

export const scheduleRouter = Router();

scheduleRouter.use(authenticate); // every route here requires a session
scheduleRouter.post('/schedule', scheduleEmails);
scheduleRouter.get('/scheduled', getScheduledEmails);
scheduleRouter.get('/sent', getSentEmails);