import type { RequestHandler } from 'express';
import { listScheduledEmails, listSentEmails } from '../../services/email.service';
import { scheduleBatch } from '../../services/scheduler.service';
import { requireUserId } from '../middlewares/authenticate';
import { paginationQuerySchema } from '../validators/pagination.validators';
import { scheduleBodySchema } from '../validators/schedule.validators';

export const scheduleEmails: RequestHandler = async (req, res) => {
  const input = scheduleBodySchema.parse(req.body);
  const result = await scheduleBatch(requireUserId(req), input);
  res.status(202).json(result); //accepted for processing, not yet sent
};

export const getScheduledEmails: RequestHandler = async (req, res) => {
  const params = paginationQuerySchema.parse(req.query);
  res.json(await listScheduledEmails(requireUserId(req), params));
};

export const getSentEmails: RequestHandler = async (req, res) => {
  const params = paginationQuerySchema.parse(req.query);
  res.json(await listSentEmails(requireUserId(req), params));
};