import { revalidateTag as nextRevalidateTag } from 'next/cache';

export const CACHE_TAGS = {
  menu: 'menu',
  deals: 'deals',
  cms: 'cms',
  settings: 'settings',
  stations: 'stations',
} as const;

interface MemoryCacheEntry {
  value: unknown;
  freshUntil: number;
  staleUntil: number;
  tags: readonly string[];
}

const globalForCache = globalThis as unknown as {
  skMemoryCache?: Map<string, MemoryCacheEntry>;
  skInFlight?: Map<string, Promise<unknown>>;
  skCacheEpoch?: number;
};

const memoryCache = (globalForCache.skMemoryCache ??= new Map<string, MemoryCacheEntry>());
const inFlight = (globalForCache.skInFlight ??= new Map<string, Promise<unknown>>());
if (typeof globalForCache.skCacheEpoch !== 'number') {
  globalForCache.skCacheEpoch = 0;
}

/**
 * Process-local L1 cache with TTL, optional stale-while-revalidate window,
 * tag-based invalidation, and in-flight promise deduplication so concurrent
 * requests never stampede the DB.
 */
export async function withMemoryCache<T>(
  key: string,
  options: { ttlMs: number; staleMs?: number; tags: readonly string[] },
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = memoryCache.get(key);

  if (cached) {
    if (cached.freshUntil > now) {
      return cached.value as T;
    }
    if (cached.staleUntil > now) {
      if (!inFlight.has(key)) {
        const startEpoch = globalForCache.skCacheEpoch ?? 0;
        const bgPromise = fetcher()
          .then((value) => {
            if ((globalForCache.skCacheEpoch ?? 0) === startEpoch) {
              const doneAt = Date.now();
              const freshUntil = doneAt + options.ttlMs;
              memoryCache.set(key, {
                value,
                freshUntil,
                staleUntil: freshUntil + (options.staleMs ?? 0),
                tags: options.tags,
              });
            }
            return value;
          })
          .catch(() => cached.value as T)
          .finally(() => {
            inFlight.delete(key);
          });
        inFlight.set(key, bgPromise);
      }
      return cached.value as T;
    }
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const startEpoch = globalForCache.skCacheEpoch ?? 0;
  const promise = fetcher()
    .then((value) => {
      if ((globalForCache.skCacheEpoch ?? 0) === startEpoch) {
        const doneAt = Date.now();
        const freshUntil = doneAt + options.ttlMs;
        memoryCache.set(key, {
          value,
          freshUntil,
          staleUntil: freshUntil + (options.staleMs ?? 0),
          tags: options.tags,
        });
      }
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateMemoryTag(tag: string): void {
  globalForCache.skCacheEpoch = (globalForCache.skCacheEpoch ?? 0) + 1;
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.tags.includes(tag)) {
      memoryCache.delete(key);
    }
  }
}

export function clearMemoryCacheForTests(): void {
  globalForCache.skCacheEpoch = (globalForCache.skCacheEpoch ?? 0) + 1;
  memoryCache.clear();
  inFlight.clear();
}

export function safeRevalidateTag(tag: string): void {
  invalidateMemoryTag(tag);
  try {
    nextRevalidateTag(tag);
  } catch {
    // No-op when invoked outside Next.js request context (e.g. Vitest integration tests)
  }
}
