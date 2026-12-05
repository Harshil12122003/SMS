'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface CacheRecord<T> {
  data: T;
  fetchedAt: number;
}

const dataCache = new Map<string, CacheRecord<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const keyListeners = new Map<string, Set<(data: unknown) => void>>();

export function clearAllQueryCache(): void {
  dataCache.clear();
  inflightRequests.clear();
}

export function setQueryCacheData<T>(key: string, data: T): void {
  dataCache.set(key, { data, fetchedAt: Date.now() });
  const listeners = keyListeners.get(key);
  if (listeners) {
    for (const listener of listeners) {
      listener(data);
    }
  }
}

export function invalidateCachePrefix(prefix: string): void {
  for (const key of dataCache.keys()) {
    if (key.startsWith(prefix)) {
      dataCache.delete(key);
    }
  }
}

export function prefetchQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 60_000
): Promise<T> {
  return fetchWithDedup(key, fetcher, ttlMs);
}

export async function fetchWithDedup<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 60_000
): Promise<T> {
  const existing = dataCache.get(key) as CacheRecord<T> | undefined;
  if (existing && Date.now() - existing.fetchedAt < ttlMs) {
    return existing.data;
  }

  const inflight = inflightRequests.get(key) as Promise<T> | undefined;
  if (inflight) {
    return inflight;
  }

  const promise = fetcher()
    .then((result) => {
      dataCache.set(key, { data: result, fetchedAt: Date.now() });
      return result;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

export function useCachedQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  options: { ttlMs?: number; enabled?: boolean } = {}
) {
  const { ttlMs = 60_000, enabled = true } = options;
  const cached = key ? (dataCache.get(key) as CacheRecord<T> | undefined) : undefined;

  const [data, setData] = useState<T | null>(cached?.data ?? null);
  const [loading, setLoading] = useState<boolean>(Boolean(enabled && key && !cached));
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const revalidate = useCallback(
    async (force = false) => {
      if (!enabled || !key) return;
      const current = dataCache.get(key) as CacheRecord<T> | undefined;
      if (current) {
        setData(current.data);
        setLoading(false);
        if (!force && Date.now() - current.fetchedAt < ttlMs) {
          return;
        }
      } else {
        setLoading(true);
      }

      setError(null);
      try {
        const result = await fetchWithDedup(
          key,
          () => fetcherRef.current(),
          force ? 0 : ttlMs
        );
        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    },
    [enabled, key, ttlMs]
  );

  useEffect(() => {
    void revalidate(false);
  }, [revalidate]);

  useEffect(() => {
    if (!key) return;
    let set = keyListeners.get(key);
    if (!set) {
      set = new Set();
      keyListeners.set(key, set);
    }
    const listener = (nextData: unknown) => {
      setData(nextData as T);
      setLoading(false);
    };
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        keyListeners.delete(key);
      }
    };
  }, [key]);

  return {
    data,
    loading,
    error,
    refresh: () => revalidate(true),
  };
}
