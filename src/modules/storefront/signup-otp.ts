import 'server-only';
import crypto from 'crypto';

/**
 * Pending customer sign-ups awaiting email OTP verification.
 * Held in process memory (single persistent Node server) - nothing is written to the
 * customer table until the OTP is verified.
 */
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

export interface PendingSignup {
  otpHash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
  name: string;
  phone: string;
  passwordHash: string;
}

const g = globalThis as unknown as { skPendingSignups?: Map<string, PendingSignup> };
const pending = g.skPendingSignups ?? new Map<string, PendingSignup>();
g.skPendingSignups = pending;

function hashOtp(email: string, otp: string): string {
  return crypto.createHash('sha256').update(`${email}:${otp}`).digest('hex');
}

function sweep() {
  const now = Date.now();
  for (const [k, v] of pending) if (v.expiresAt < now) pending.delete(k);
}

export function generateOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function getPending(email: string): PendingSignup | undefined {
  sweep();
  return pending.get(email);
}

export function savePending(
  email: string,
  otp: string,
  data: Pick<PendingSignup, 'name' | 'phone' | 'passwordHash'>
) {
  const now = Date.now();
  pending.set(email, {
    ...data,
    otpHash: hashOtp(email, otp),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    sentAt: now,
  });
}

export function clearPending(email: string) {
  pending.delete(email);
}

/** Returns 'ok' | 'expired' | 'invalid' | 'locked'. Deletes the entry on success/expiry/lock. */
export function checkOtp(
  email: string,
  otp: string
): { status: 'ok'; entry: PendingSignup } | { status: 'expired' | 'invalid' | 'locked' } {
  const entry = pending.get(email);
  if (!entry) return { status: 'expired' };
  if (entry.expiresAt < Date.now()) {
    pending.delete(email);
    return { status: 'expired' };
  }
  const a = Buffer.from(hashOtp(email, otp));
  const b = Buffer.from(entry.otpHash);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    return { status: 'ok', entry };
  }
  entry.attempts += 1;
  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    pending.delete(email);
    return { status: 'locked' };
  }
  return { status: 'invalid' };
}
