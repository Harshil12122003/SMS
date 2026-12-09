import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { TtlCache } from '../src/lib/ttlCache.js';
import {
  CACHE_VERSION,
  DistributedCache,
  buildTenantCacheKey,
  isRedisConfigured,
  redisPipeline,
} from '../src/lib/distributedStore.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';

describe('TtlCache & Upstash Redis Integration', () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it('TtlCache tracks hits, misses, eviction, and deduplicates getOrLoad calls', async () => {
    const cache = new TtlCache<number>(2);
    expect(cache.get('missing')).toBeUndefined();

    cache.set('a', 1, 5000);
    cache.set('b', 2, 5000);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3, 5000);
    expect(cache.get('a')).toBeUndefined();

    const loader = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return 99;
    });
    const [r1, r2, r3] = await Promise.all([
      cache.getOrLoad('shared', 5000, loader),
      cache.getOrLoad('shared', 5000, loader),
      cache.getOrLoad('shared', 5000, loader),
    ]);
    expect([r1, r2, r3]).toEqual([99, 99, 99]);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(cache.get('shared')).toBe(99);
    expect(cache.getStats().hits).toBe(2);
  });

  it('buildTenantCacheKey enforces versioned Mandal isolation', () => {
    const k1 = buildTenantCacheKey('mandal-1', 'dashboard', 'summary');
    const k2 = buildTenantCacheKey('mandal-2', 'dashboard', 'summary');
    expect(k1).toBe(`baps:${CACHE_VERSION}:mandal-1:dashboard:summary`);
    expect(k1).not.toBe(k2);
  });

  it('redisPipeline succeeds with valid Upstash response and falls back to null on errors', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    expect(isRedisConfigured()).toBe(true);

    const okFetch = vi.fn(async () =>
      new Response(JSON.stringify([{ result: 'OK' }, { result: 42 }]), { status: 200 })
    ) as unknown as typeof fetch;

    const okRes = await redisPipeline([['SET', 'k', 'v'], ['INCR', 'c']], okFetch);
    expect(okRes).toEqual(['OK', 42]);

    const errFetch = vi.fn(async () =>
      new Response('upstream error', { status: 500 })
    ) as unknown as typeof fetch;
    expect(await redisPipeline([['GET', 'k']], errFetch)).toBeNull();

    const netFailFetch = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    expect(await redisPipeline([['GET', 'k']], netFailFetch)).toBeNull();
  });

  it('DistributedCache reads from Redis L2 on local miss and degrades gracefully on Redis outage', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify([{ result: JSON.stringify({ count: 7 }) }]), { status: 200 })
    ) as unknown as typeof fetch;

    const cache = new DistributedCache<{ count: number }>();
    const val = await cache.get('baps:v1:mandal-a:stats:latest');
    expect(val).toEqual({ count: 7 });

    // Simulate Redis outage -> local L1 still serves cached data without throwing
    globalThis.fetch = vi.fn(async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    expect(await cache.get('baps:v1:mandal-a:stats:latest')).toEqual({ count: 7 });
    await cache.set('baps:v1:mandal-a:stats:fallback', { count: 12 }, 5000);
    expect(await cache.get('baps:v1:mandal-a:stats:fallback')).toEqual({ count: 12 });
  });

  it('createRateLimiter enforces Redis distributed limit and falls back to in-memory on Redis failure', async () => {
    process.env.NODE_ENV = 'development';
    process.env.UPSTASH_REDIS_REST_URL = 'https://example-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    let counter = 0;
    globalThis.fetch = vi.fn(async () => {
      counter += 1;
      return new Response(JSON.stringify([{ result: counter }, { result: 1 }]), { status: 200 });
    }) as unknown as typeof fetch;

    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2, prefix: 'test-rl' });
    const runReq = async () => {
      const headers: Record<string, string> = {};
      const req = { ip: '10.0.0.1' } as Request;
      const res = {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
      } as unknown as Response;
      let passedErr: unknown = null;
      const next: NextFunction = (err?: unknown) => {
        passedErr = err ?? null;
      };
      await limiter(req, res, next);
      return { headers, passedErr };
    };

    expect((await runReq()).passedErr).toBeNull();
    expect((await runReq()).passedErr).toBeNull();
    const blocked = await runReq();
    expect((blocked.passedErr as { statusCode?: number })?.statusCode).toBe(429);

    // Simulate Redis failure -> falls back to local in-memory limiter
    globalThis.fetch = vi.fn(async () => {
      throw new Error('Redis timeout');
    }) as unknown as typeof fetch;
    const fallback1 = await runReq();
    expect(fallback1.passedErr).toBeNull();
  });
});
