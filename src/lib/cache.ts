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
  expiresAt: number;
  tags: readonly string[];
}

const globalForCache = globalThis as unknown as {
  skMemoryCache?: Map<string, MemoryCacheEntry>;
  skInFlight?: Map<string, Promise<unknown>>;
};

const memoryCache = (globalForCache.skMemoryCache ??= new Map<string, MemoryCacheEntry>());
const inFlight = (globalForCache.skInFlight ??= new Map<string, Promise<unknown>>());

/**
 * Process-local L1 cache with TTL, tag-based invalidation, and in-flight
 * promise deduplication so concurrent requests never stampede the remote DB.
 */
export async function withMemoryCache<T>(
  key: string,
  options: { ttlMs: number; tags: readonly string[] },
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const promise = fetcher()
    .then((value) => {
      memoryCache.set(key, {
        value,
        expiresAt: Date.now() + options.ttlMs,
        tags: options.tags,
      });
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateMemoryTag(tag: string): void {
  for (const [key, entry] of memoryCache.entries()) {
    if (entry.tags.includes(tag)) {
      memoryCache.delete(key);
    }
  }
}

export function safeRevalidateTag(tag: string): void {
  invalidateMemoryTag(tag);
  try {
    nextRevalidateTag(tag);
  } catch {
    // No-op when invoked outside Next.js request context (e.g. Vitest integration tests)
  }
}
