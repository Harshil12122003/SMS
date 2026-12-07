import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import { healthRouter } from './routes/health.js';
import { createMeRouter } from './routes/me.js';
import { createAuthRouter } from './routes/auth.js';
import { createProtectedStubsRouter } from './routes/protectedStubs.js';
import { createPlatformRouter } from './routes/platform.js';
import { createMandalRouter } from './routes/mandal.js';
import { createKaryakarRouter } from './routes/karyakar.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import type { AuthRepository } from './services/authService.js';
import type { PlatformRepository } from './services/platformService.js';
import type { MandalRepository } from './services/mandalService.js';
import type { KaryakarRepository } from './services/karyakarService.js';

export interface AppConfig {
  corsOrigin: string;
  authRepo?: AuthRepository;
  platformRepo?: PlatformRepository;
  mandalRepo?: MandalRepository;
  karyakarRepo?: KaryakarRepository;
  onSyncSabhas?: () => Promise<unknown>;
}

export function createApp(config: AppConfig) {
  const app = express();

  const configuredOrigins = config.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) {
    configuredOrigins.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    configuredOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || configuredOrigins.includes('*') || configuredOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1', healthRouter);

  if (config.onSyncSabhas) {
    app.get('/api/v1/cron/sabhas', async (req, res, next) => {
      try {
        const secret = process.env.CRON_SECRET;
        if (secret && req.headers.authorization !== `Bearer ${secret}`) {
          res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid cron secret' } });
          return;
        }
        const summary = await config.onSyncSabhas!();
        res.json({ ok: true, summary });
      } catch (err) {
        next(err);
      }
    });
  }

  app.use(
    '/api/v1',
    createRateLimiter({
      windowMs: 60_000,
      maxRequests: 120,
    })
  );

  if (config.authRepo) {
    app.use('/api/v1', createAuthRouter(config.authRepo));
    app.use('/api/v1', createMeRouter(config.authRepo));
    if (config.platformRepo) {
      app.use('/api/v1/platform', createPlatformRouter(config.authRepo, config.platformRepo));
    }
    if (config.mandalRepo) {
      const mandalRouter = createMandalRouter(config.authRepo, config.mandalRepo);
      app.use('/api/v1/mandal', mandalRouter);
      app.use('/api/v1/mandals/:mandalId', mandalRouter);
    }
    if (config.karyakarRepo) {
      const karyakarRouter = createKaryakarRouter(config.authRepo, config.karyakarRepo);
      app.use('/api/v1/karyakar', karyakarRouter);
      app.use('/api/v1/mandals/:mandalId/karyakar', karyakarRouter);
    }
    app.use('/api/v1', createProtectedStubsRouter(config.authRepo));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
