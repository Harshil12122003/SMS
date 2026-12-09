import { TtlCache } from './ttlCache.js';

export const CACHE_VERSION = 'v1';

export function buildTenantCacheKey(
  mandalId: string | 'platform',
  namespace: string,
  key: string
): string {
  return `baps:${CACHE_VERSION}:${mandalId}:${namespace}:${key}`;
}

export function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

/**
 * Minimal Upstash Redis REST pipeline client with automatic null fallback on outages.
 */
export async function redisPipeline(
  commands: Array<Array<string | number>>,
  fetchImpl: typeof fetch = fetch
): Promise<unknown[] | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetchImpl(`${url.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(commands),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(data)) return null;
      if (data.some((item) => item && typeof item.error === 'string')) return null;
      return data.map((item) => item?.result);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export class DistributedCache<T> {
  private readonly local = new TtlCache<T>(1000);
  private readonly inFlight = new Map<string, Promise<T>>();

  async get(key: string): Promise<T | undefined> {
    const localVal = this.local.get(key);
    if (localVal !== undefined) return localVal;

    if (!isRedisConfigured()) return undefined;
    const res = await redisPipeline([['GET', key]]);
    const raw = res?.[0];
    if (typeof raw !== 'string') return undefined;
    try {
      const parsed = JSON.parse(raw) as T;
      this.local.set(key, parsed, 10_000);
      return parsed;
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    this.local.set(key, value, ttlMs);
    if (!isRedisConfigured() || ttlMs <= 0) return;
    await redisPipeline([
      ['SET', key, JSON.stringify(value), 'PX', Math.max(1, Math.round(ttlMs))],
    ]);
  }

  async getOrLoad(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const existing = await this.get(key);
    if (existing !== undefined) return existing;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = loader()
      .then(async (value) => {
        await this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  async delete(key: string): Promise<void> {
    this.local.delete(key);
    this.inFlight.delete(key);
    if (!isRedisConfigured()) return;
    await redisPipeline([['DEL', key]]);
  }

  getLocalStats() {
    return this.local.getStats();
  }
}
