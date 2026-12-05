import { Router } from 'express';
import { DEFAULT_TIMEZONE } from '@baps-sabha/shared';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'baps-sabha-api',
    timezone: DEFAULT_TIMEZONE,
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
    timestamp: new Date().toISOString(),
  });
});
