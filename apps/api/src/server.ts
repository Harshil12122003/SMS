import express from 'express';
import { loadEnv } from './config/env.js';
import { createSupabaseClients } from './config/supabase.js';
import { SupabaseAuthRepository } from './services/authService.js';
import { SupabasePlatformRepository } from './services/platformService.js';
import { SupabaseMandalRepository } from './services/mandalService.js';
import { SupabaseKaryakarRepository } from './services/karyakarService.js';
import { syncAllActiveMandalsSabhas } from './services/sabhaScheduler.js';
import { createApp } from './app.js';
import { healthRouter } from './routes/health.js';

function buildExpressApp() {
  try {
    const env = loadEnv();
    const supabase = createSupabaseClients(env);
    const authRepo = supabase ? new SupabaseAuthRepository(supabase.admin) : undefined;
    const platformRepo = supabase ? new SupabasePlatformRepository(supabase.admin) : undefined;
    const mandalRepo = supabase ? new SupabaseMandalRepository(supabase.admin) : undefined;
    const karyakarRepo = supabase ? new SupabaseKaryakarRepository(supabase.admin) : undefined;

    const app = createApp({
      corsOrigin: env.CORS_ORIGIN,
      authRepo,
      platformRepo,
      mandalRepo,
      karyakarRepo,
      onSyncSabhas: supabase ? () => syncAllActiveMandalsSabhas(supabase.admin) : undefined,
    });

    if (!process.env.VERCEL) {
      app.listen(env.PORT, () => {
        console.log(`BAPS Sabha API listening on port ${env.PORT} (${env.NODE_ENV})`);
      });
      if (supabase) {
        const timer = setInterval(() => {
          void syncAllActiveMandalsSabhas(supabase.admin).catch((err) => {
            console.error('[SabhaScheduler] Sync error:', err);
          });
        }, 60_000);
        timer.unref();
      }
    }

    return app;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'API initialization failed';
    console.error('[BAPS Sabha API] Startup error:', message);

    const fallback = express();
    fallback.use('/api/v1', healthRouter);
    fallback.use((_req, res) => {
      res.status(503).json({
        error: {
          code: 'API_ENV_MISCONFIGURED',
          message,
        },
      });
    });
    return fallback;
  }
}

const app = buildExpressApp();
export default app;
