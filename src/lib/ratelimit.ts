import { RateLimitedError } from './errors';

export type LimitName =
  | 'login'
  | 'staffLogin'
  | 'pin'
  | 'checkout'
  | 'coupon'
  | 'contact'
  | 'ably'
  | 'track';

const LIMITS: Record<LimitName, { max: number; windowMs: number }> = {
  // Per-device 3-strike progressive lockout (AuthDeviceLockout) is the primary brute-force shield;
  // IP-level limits provide a secondary DoS ceiling without blocking multiple shop devices on one Wi-Fi NAT IP.
  login: { max: 30, windowMs: 15 * 60 * 1000 },
  // Admin/staff password login: stricter than customer login (device lockout is the main shield).
  staffLogin: { max: 15, windowMs: 15 * 60 * 1000 },
  pin: { max: 30, windowMs: 5 * 60 * 1000 },
  checkout: { max: 10, windowMs: 60 * 1000 },
  coupon: { max: 10, windowMs: 60 * 1000 },
  contact: { max: 10, windowMs: 10 * 60 * 1000 },
  ably: { max: 30, windowMs: 60 * 1000 },
  track: { max: 15, windowMs: 60 * 1000 },
};

const buckets = new Map<string, number[]>();
let lastPruneAt = 0;

function pruneStaleBuckets(now: number): void {
  if (now - lastPruneAt < 5 * 60 * 1000 && buckets.size < 2000) return;
  lastPruneAt = now;
  const maxWindowMs = 15 * 60 * 1000;
  for (const [k, timestamps] of buckets.entries()) {
    const newest = timestamps[timestamps.length - 1] ?? 0;
    if (now - newest > maxWindowMs) {
      buckets.delete(k);
    }
  }
}

export async function checkRateLimit(name: LimitName, identifier: string): Promise<void> {
  const cfg = LIMITS[name];
  const now = Date.now();
  pruneStaleBuckets(now);
  const key = `${name}:${identifier}`;
  const cutoff = now - cfg.windowMs;

  const existing = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (existing.length >= cfg.max) {
    throw new RateLimitedError(`Too many ${name} attempts. Please wait a moment.`);
  }
  existing.push(now);
  buckets.set(key, existing);
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
