import type { NextFunction, Request, Response } from 'express';
import { isRedisConfigured, redisPipeline } from '../lib/distributedStore.js';
import { AppError } from './errorHandler.js';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  prefix?: string;
}

export function createRateLimiter(options: RateLimitOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const prefix = options.prefix ?? 'api';

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (process.env.NODE_ENV === 'test') {
      next();
      return;
    }

    const now = Date.now();
    const clientIp = req.ip || 'unknown';

    if (isRedisConfigured()) {
      const windowBucket = Math.floor(now / options.windowMs);
      const redisKey = `rl:${prefix}:${clientIp}:${windowBucket}`;
      const results = await redisPipeline([
        ['INCR', redisKey],
        ['PEXPIRE', redisKey, options.windowMs],
      ]);

      const count = typeof results?.[0] === 'number' ? results[0] : null;
      if (count !== null) {
        const remaining = Math.max(0, options.maxRequests - count);
        res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        if (count > options.maxRequests) {
          next(
            new AppError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.')
          );
          return;
        }
        next();
        return;
      }
      // Graceful fallback to local memory limiter if Redis is unavailable
    }

    const current = hits.get(clientIp);
    if (!current || current.resetAt <= now) {
      hits.set(clientIp, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - 1));
      next();
      return;
    }

    current.count += 1;
    const remaining = Math.max(0, options.maxRequests - current.count);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (current.count > options.maxRequests) {
      next(new AppError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.'));
      return;
    }

    next();
  };
}
