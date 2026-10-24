import type { RequestHandler } from 'express';
import { checkDependencies } from '../../services/health.service';

export const getHealth: RequestHandler = async (_req, res) => {
  const checks = await checkDependencies();
  const healthy = checks.database && checks.redis;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    uptime: process.uptime(),
    checks,
  });
};
