import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearMemoryCacheForTests,
  invalidateMemoryTag,
  withMemoryCache,
} from '@/lib/cache';

describe('L1 Memory Cache with Stale-While-Revalidate & Epoch Protection', () => {
  beforeEach(() => {
    clearMemoryCacheForTests();
    vi.useRealTimers();
  });

  it('serves fresh hits from memory without invoking fetcher again', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');

    const first = await withMemoryCache(
      'test:fresh',
      { ttlMs: 1000, staleMs: 1000, tags: ['menu'] },
      fetcher
    );
    const second = await withMemoryCache(
      'test:fresh',
      { ttlMs: 1000, staleMs: 1000, tags: ['menu'] },
      fetcher
    );

    expect(first).toBe('v1');
    expect(second).toBe('v1');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns stale value immediately during staleMs window and refreshes in background', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    let resolveSecond: (val: string) => void = () => {};
    const secondPromise = new Promise<string>((resolve) => {
      resolveSecond = resolve;
    });

    const fetcher = vi
      .fn()
      .mockResolvedValueOnce('initial-value')
      .mockImplementationOnce(() => secondPromise);

    const v1 = await withMemoryCache(
      'test:swr',
      { ttlMs: 100, staleMs: 500, tags: ['menu'] },
      fetcher
    );
    expect(v1).toBe('initial-value');

    // Advance past fresh ttlMs (100ms), but still inside staleMs (600ms total)
    vi.advanceTimersByTime(150);

    const staleReturn = await withMemoryCache(
      'test:swr',
      { ttlMs: 100, staleMs: 500, tags: ['menu'] },
      fetcher
    );
    expect(staleReturn).toBe('initial-value');
    expect(fetcher).toHaveBeenCalledTimes(2);

    resolveSecond('refreshed-value');
    await vi.waitFor(async () => {
      const freshAgain = await withMemoryCache(
        'test:swr',
        { ttlMs: 100, staleMs: 500, tags: ['menu'] },
        fetcher
      );
      expect(freshAgain).toBe('refreshed-value');
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('evicts tagged entries immediately and prevents pre-invalidation in-flight fetch from writing stale data', async () => {
    let resolveInFlight: (val: string) => void = () => {};
    const inFlightPromise = new Promise<string>((resolve) => {
      resolveInFlight = resolve;
    });

    const staleFetcher = vi.fn().mockImplementationOnce(() => inFlightPromise);
    const pendingCall = withMemoryCache(
      'test:epoch',
      { ttlMs: 5000, staleMs: 5000, tags: ['settings'] },
      staleFetcher
    );

    // Invalidate while the first fetch is still in flight
    invalidateMemoryTag('settings');

    // Resolve the old fetch with stale data; epoch guard must drop its cache write
    resolveInFlight('stale-pre-invalidation');
    await pendingCall;

    const freshFetcher = vi.fn().mockResolvedValueOnce('fresh-post-invalidation');
    const afterInvalidation = await withMemoryCache(
      'test:epoch',
      { ttlMs: 5000, staleMs: 5000, tags: ['settings'] },
      freshFetcher
    );

    expect(afterInvalidation).toBe('fresh-post-invalidation');
    expect(freshFetcher).toHaveBeenCalledTimes(1);
  });
});
