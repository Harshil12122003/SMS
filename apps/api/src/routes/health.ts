import { Router } from 'express';
import { DEFAULT_TIMEZONE } from '@baps-sabha/shared';
import { isRedisConfigured } from '../lib/distributedStore.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  const mem = process.memoryUsage();
  res.status(200).json({
    status: 'ok',
    service: 'baps-sabha-api',
    timezone: DEFAULT_TIMEZONE,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1_048_576),
      heapUsed: Math.round(mem.heapUsed / 1_048_576),
    },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', (_req, res) => {
  const supabaseConfigured = Boolean(
    process.env.SUPABASE_URL &&
      process.env.SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  res.status(200).json({
    status: 'ready',
    supabaseConfigured,
    redisConfigured: isRedisConfigured(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});
