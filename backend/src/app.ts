import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiRouter } from './api/routes';
import { notFound } from './api/middlewares/notFound';
import { errorHandler } from './api/middlewares/errorHandler';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: '2mb' })); // large recipient lists
  app.use(cookieParser());

  app.use('/api', apiRouter);
  app.use(notFound);
  app.use(errorHandler);

  //   app.get('/api/health', (_req, res) => {
  //     res.json({ status: 'ok', uptime: process.uptime() });
  //   });

  return app;
}
