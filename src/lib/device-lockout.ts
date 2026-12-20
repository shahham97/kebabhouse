import 'server-only';
import crypto from 'crypto';
import { cookies, headers } from 'next/headers';
import type { AuthDeviceLockout, Prisma } from '@prisma/client';
import { db } from './db';
import { RateLimitedError } from './errors';
import { writeAudit } from './audit';
import { notifySecurityLockout } from './notify';
import type { StaffActor } from './auth';
import {
  LOCKOUT_THRESHOLD,
  buildFailureBreakdownText,
  describeUserAgent,
  formatLockoutDuration,
  formatRemainingLockout,
  getLockoutDurationMinutes,
} from './security-policy';

export const DEVICE_ID_COOKIE = 'sk_device_id';

export interface AttemptDetailEntry {
  type: 'password' | 'pin';
  portal: 'admin' | 'staff';
  email?: string;
  at: string;
}

export interface DeviceIdentity {
  deviceKey: string;
  ipUaHash: string;
  ip: string;
  userAgent: string;
  deviceLabel: string;
  fromCookie: boolean;
}

export interface DeviceLockoutStatus {
  locked: boolean;
  deviceKey: string;
  ip: string;
  lockedUntil: Date | null;
  remainingText: string;
  lockoutLevel: number;
  lastLockoutDurationMin: number;
  lastLockoutReason: string;
  failedAttempts: number;
  remainingAttempts: number;
}

function getSigningSecret(): string {
  return process.env.APP_SECRET || 'star-kebab-dev-secret-change-in-prod';
}

export function computeIpUaHash(ip: string, userAgent: string): string {
  const normalizedIp = (ip || '127.0.0.1').trim().toLowerCase();
  const normalizedUa = (userAgent || '').trim().toLowerCase();
  return crypto
    .createHash('sha256')
    .update(`${normalizedIp}|${normalizedUa}`)
    .digest('hex')
    .slice(0, 32);
}

export function signDeviceId(rawId: string): string {
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(rawId)
    .digest('hex')
    .slice(0, 20);
  return `${rawId}.${sig}`;
}

export function verifySignedDeviceId(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null;
  const dotIdx = cookieValue.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const rawId = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!/^[a-f0-9-]{16,64}$/i.test(rawId) || !/^[a-f0-9]{20}$/i.test(sig)) {
    return null;
  }
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(rawId)
    .digest('hex')
    .slice(0, 20);
  try {
    if (crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))) {
      return rawId;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeIp(raw: string | null | undefined): string {
  const s = (raw || '').trim();
  if (!s) return '';
  // Strip IPv6-mapped IPv4 prefix (e.g. ::ffff:203.0.113.5 -> 203.0.113.5)
  const stripped = s.replace(/^::ffff:/i, '');
  return stripped.toLowerCase();
}

export async function readClientIpAndUa(): Promise<{ ip: string; userAgent: string }> {
  try {
    const h = await headers();
    const cfIp = normalizeIp(h.get('cf-connecting-ip'));
    const vercelIp = normalizeIp(h.get('x-vercel-forwarded-for')?.split(',')[0]);
    const realIp = normalizeIp(h.get('x-real-ip'));
    const fwdIp = normalizeIp(h.get('x-forwarded-for')?.split(',')[0]);
    const ip = cfIp || vercelIp || realIp || fwdIp || '127.0.0.1';
    const userAgent = (h.get('user-agent') || '').slice(0, 500);
    return { ip, userAgent };
  } catch {
    return { ip: '127.0.0.1', userAgent: '' };
  }
}

/**
 * Resolves BOTH:
 * 1. Signed HttpOnly `sk_device_id` cookie (persists across tabs in the same browser profile)
 * 2. Deterministic `ipUaHash` (`sha256(ip|userAgent)`), which matches Incognito windows and
 *    cookie-cleared sessions on the SAME device/browser, while remaining distinct for a
 *    different physical device (different OS/browser UA or different network IP).
 */
export async function resolveDeviceIdentity(options?: {
  allowSetCookie?: boolean;
}): Promise<DeviceIdentity> {
  const { ip, userAgent } = await readClientIpAndUa();
  const deviceLabel = describeUserAgent(userAgent);
  const ipUaHash = computeIpUaHash(ip, userAgent);

  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(DEVICE_ID_COOKIE)?.value;
    const verified = verifySignedDeviceId(rawCookie);
    if (verified) {
      return {
        deviceKey: `dev:${verified}`,
        ipUaHash,
        ip,
        userAgent,
        deviceLabel,
        fromCookie: true,
      };
    }

    if (options?.allowSetCookie) {
      const freshId = crypto.randomBytes(16).toString('hex');
      const signed = signDeviceId(freshId);
      let isHttps = process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://') ?? false;
      try {
        const h = await headers();
        const proto = h.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
        if (proto === 'https') isHttps = true;
        else if (proto === 'http') isHttps = false;
      } catch {
        // Fall back to configured app URL
      }
      try {
        cookieStore.set(DEVICE_ID_COOKIE, signed, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production' && isHttps,
          path: '/',
          maxAge: 365 * 24 * 60 * 60,
        });
      } catch {
        // Ignore if called in a read-only server component render context
      }
    }
  } catch {
    // Fall through to ipua fallback
  }

  return {
    deviceKey: `ipua:${ipUaHash.slice(0, 24)}`,
    ipUaHash,
    ip,
    userAgent,
    deviceLabel,
    fromCookie: false,
  };
}

/**
 * Finds any matching lockout record for this device by EITHER signed cookie `deviceKey`,
 * `ipUaHash`, OR the device's physical `ip` address — so switching tabs, opening Incognito,
 * opening another browser profile, or switching browsers (Chrome -> Edge/Firefox) on the
 * same device/IP cannot bypass the lockout timer.
 */
async function findMatchingLockoutRecord(
  identity: DeviceIdentity
): Promise<AuthDeviceLockout | null> {
  const orConditions: Prisma.AuthDeviceLockoutWhereInput[] = [
    { deviceKey: identity.deviceKey },
    { ipUaHash: identity.ipUaHash },
  ];
  if (identity.ip) {
    orConditions.push({ ip: identity.ip });
  }

  const candidates = await db.authDeviceLockout.findMany({
    where: { OR: orConditions },
    orderBy: [{ updatedAt: 'desc' }],
    take: 10,
  });

  if (candidates.length === 0) return null;

  const now = new Date();
  const activelyLocked = candidates.find(
    (row) => row.lockedUntil && row.lockedUntil > now
  );
  return activelyLocked ?? candidates[0] ?? null;
}

export async function checkDeviceLockoutStatus(): Promise<DeviceLockoutStatus> {
  const identity = await resolveDeviceIdentity({ allowSetCookie: false });
  const row = await findMatchingLockoutRecord(identity);

  const now = new Date();
  const isLocked = Boolean(row?.lockedUntil && row.lockedUntil > now);

  return {
    locked: isLocked,
    deviceKey: identity.deviceKey,
    ip: identity.ip,
    lockedUntil: isLocked && row?.lockedUntil ? row.lockedUntil : null,
    remainingText: isLocked && row?.lockedUntil ? formatRemainingLockout(row.lockedUntil, now) : '',
    lockoutLevel: row?.lockoutLevel ?? 0,
    lastLockoutDurationMin: row?.lastLockoutDurationMin ?? 0,
    lastLockoutReason: row?.lastLockoutReason ?? '',
    failedAttempts: row?.failedAttempts ?? 0,
    remainingAttempts: isLocked
      ? 0
      : Math.max(0, LOCKOUT_THRESHOLD - (row?.failedAttempts ?? 0)),
  };
}

export async function assertDeviceNotLocked(): Promise<DeviceIdentity> {
  const identity = await resolveDeviceIdentity({ allowSetCookie: true });
  const row = await findMatchingLockoutRecord(identity);

  const now = new Date();
  if (row?.lockedUntil && row.lockedUntil > now) {
    const remaining = formatRemainingLockout(row.lockedUntil, now);
    const durationText = formatLockoutDuration(row.lastLockoutDurationMin || 30);
    throw new RateLimitedError(
      `This device is locked for ${durationText} due to too many failed login attempts. Try again in ${remaining}, or ask the Admin to unlock this device.`,
      {
        lockedUntilIso: row.lockedUntil.toISOString(),
        durationLabel: durationText,
        lockoutLevel: row.lockoutLevel || 1,
        ip: row.ip || identity.ip,
        reason: row.lastLockoutReason || 'Too many failed login attempts',
      }
    );
  }

  return identity;
}

function parseAttemptDetails(raw: unknown): AttemptDetailEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is AttemptDetailEntry => {
      if (!item || typeof item !== 'object') return false;
      const r = item as Record<string, unknown>;
      return (r.type === 'password' || r.type === 'pin') && typeof r.at === 'string';
    })
    .slice(-14);
}

export async function recordFailedLoginAttempt(args: {
  attemptType: 'password' | 'pin';
  portal: 'admin' | 'staff';
  attemptedEmail?: string;
  reason?: string;
}): Promise<{
  lockedNow: boolean;
  lockedUntil?: Date;
  durationMin?: number;
  lockoutLevel?: number;
  breakdown?: string;
  ip?: string;
  remainingAttempts: number;
  failedAttempts: number;
}> {
  const identity = await resolveDeviceIdentity({ allowSetCookie: true });
  const now = new Date();
  const cleanEmail = (args.attemptedEmail || '').trim().toLowerCase();

  let existing = await findMatchingLockoutRecord(identity);

  // If already actively locked, reject immediately without re-triggering email
  if (existing?.lockedUntil && existing.lockedUntil > now) {
    const remaining = formatRemainingLockout(existing.lockedUntil, now);
    const durationText = formatLockoutDuration(existing.lastLockoutDurationMin || 30);
    throw new RateLimitedError(
      `This device is locked for ${durationText} due to too many failed login attempts. Try again in ${remaining}, or ask the Admin to unlock this device.`,
      {
        lockedUntilIso: existing.lockedUntil.toISOString(),
        durationLabel: durationText,
        lockoutLevel: existing.lockoutLevel || 1,
        ip: existing.ip || identity.ip,
        reason: existing.lastLockoutReason || 'Too many failed login attempts',
      }
    );
  }

  // Atomic increment: parallel/burst guesses must each be counted (read-then-write lost updates
  // let an attacker slip many attempts past the 3-strike threshold).
  const pwInc = args.attemptType === 'password' ? 1 : 0;
  const pinInc = args.attemptType === 'pin' ? 1 : 0;
  const bumpExisting = (id: string) =>
    db.authDeviceLockout.update({
      where: { id },
      data: {
        failedAttempts: { increment: 1 },
        wrongPasswordCount: { increment: pwInc },
        wrongPinCount: { increment: pinInc },
      },
    });
  if (existing) {
    existing = await bumpExisting(existing.id);
  } else {
    try {
      existing = await db.authDeviceLockout.create({
        data: {
          deviceKey: identity.deviceKey,
          ipUaHash: identity.ipUaHash,
          deviceLabel: identity.deviceLabel,
          ip: identity.ip,
          userAgent: identity.userAgent,
          failedAttempts: 1,
          wrongPasswordCount: pwInc,
          wrongPinCount: pinInc,
          lastPortal: args.portal,
          lastAttemptedEmail: cleanEmail,
        },
      });
    } catch {
      // Concurrent request created the row first (unique deviceKey) -> count on top of it
      const raced = await findMatchingLockoutRecord(identity);
      if (!raced) throw new Error('Could not record failed login attempt');
      existing = await bumpExisting(raced.id);
    }
  }
  const nextFailed = existing.failedAttempts;
  const nextWrongPassword = existing.wrongPasswordCount;
  const nextWrongPin = existing.wrongPinCount;

  const prevDetails = parseAttemptDetails(existing?.attemptDetailsJson);
  const nextDetails: AttemptDetailEntry[] = [
    ...prevDetails,
    {
      type: args.attemptType,
      portal: args.portal,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      at: now.toISOString(),
    },
  ].slice(-15);

  const anonymousActor = {
    type: 'anonymous' as const,
    id: null,
    key: `ip:${identity.ip}`,
  };

  // Always audit the failed attempt
  await writeAudit(
    anonymousActor,
    args.attemptType === 'pin' ? 'security.pin_failed' : 'security.login_failed',
    {
      entity: 'security',
      entityId: identity.deviceKey,
      roleName: args.portal === 'admin' ? 'Admin Login Attempt' : 'Staff Login Attempt',
      after: {
        portal: args.portal,
        attemptType: args.attemptType,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        deviceLabel: identity.deviceLabel,
        deviceKey: identity.deviceKey.slice(0, 18),
        failedCount: nextFailed,
        wrongPasswordCount: nextWrongPassword,
        wrongPinCount: nextWrongPin,
        reason: args.reason || 'Invalid credentials',
      },
    }
  );

  // Trigger progressive device lockout on 3rd collective failed attempt
  if (nextFailed >= LOCKOUT_THRESHOLD) {
    const nextLevel = (existing?.lockoutLevel ?? 0) + 1;
    const durationMin = getLockoutDurationMinutes(nextLevel);
    const lockedUntil = new Date(now.getTime() + durationMin * 60 * 1000);
    const breakdown = buildFailureBreakdownText(nextWrongPassword, nextWrongPin);

    const saved = existing
      ? await db.authDeviceLockout.update({
          where: { id: existing.id },
          data: {
            ipUaHash: identity.ipUaHash,
            deviceLabel: identity.deviceLabel,
            ip: identity.ip,
            userAgent: identity.userAgent,
            failedAttempts: 0,
            wrongPasswordCount: 0,
            wrongPinCount: 0,
            lockoutLevel: nextLevel,
            totalLockouts: { increment: 1 },
            lockedUntil,
            lastLockedAt: now,
            lastLockoutDurationMin: durationMin,
            lastLockoutReason: breakdown,
            lastPortal: args.portal,
            lastAttemptedEmail: cleanEmail || existing.lastAttemptedEmail || '',
            attemptDetailsJson: nextDetails as unknown as Prisma.InputJsonValue,
            unlockedAt: null,
            unlockedByStaffId: null,
            unlockedByStaffName: null,
          },
        })
      : await db.authDeviceLockout.create({
          data: {
            deviceKey: identity.deviceKey,
            ipUaHash: identity.ipUaHash,
            deviceLabel: identity.deviceLabel,
            ip: identity.ip,
            userAgent: identity.userAgent,
            failedAttempts: 0,
            wrongPasswordCount: 0,
            wrongPinCount: 0,
            lockoutLevel: nextLevel,
            totalLockouts: 1,
            lockedUntil,
            lastLockedAt: now,
            lastLockoutDurationMin: durationMin,
            lastLockoutReason: breakdown,
            lastPortal: args.portal,
            lastAttemptedEmail: cleanEmail,
            attemptDetailsJson: nextDetails as unknown as Prisma.InputJsonValue,
          },
        });

    const attemptedEmails = Array.from(
      new Set(
        nextDetails
          .slice(-LOCKOUT_THRESHOLD)
          .map((d) => d.email)
          .filter((e): e is string => Boolean(e))
      )
    );

    await writeAudit(anonymousActor, 'security.device_locked', {
      entity: 'security',
      entityId: saved.id,
      roleName: 'Security System',
      after: {
        name: `${identity.ip} (${formatLockoutDuration(durationMin)})`,
        ip: identity.ip,
        deviceLabel: identity.deviceLabel,
        deviceKey: identity.deviceKey.slice(0, 18),
        lockoutLevel: nextLevel,
        durationMinutes: durationMin,
        lockedUntil: lockedUntil.toISOString(),
        wrongPasswordCount: nextWrongPassword,
        wrongPinCount: nextWrongPin,
        breakdown,
        portal: args.portal,
        attemptedEmails,
      },
    });

    const emailJob = notifySecurityLockout({
      lockoutId: saved.id,
      ip: identity.ip,
      deviceLabel: identity.deviceLabel,
      deviceKey: identity.deviceKey,
      userAgent: identity.userAgent,
      durationMinutes: durationMin,
      lockoutLevel: nextLevel,
      lockedUntil,
      occurredAt: now,
      wrongPasswordCount: nextWrongPassword,
      wrongPinCount: nextWrongPin,
      failureBreakdown: breakdown,
      portal: args.portal,
      attemptedEmails,
    });

    if (process.env.NOTIFY_AWAIT_EMAILS === '1') {
      await emailJob;
    }

    return {
      lockedNow: true,
      lockedUntil,
      durationMin,
      lockoutLevel: nextLevel,
      breakdown,
      ip: identity.ip,
      remainingAttempts: 0,
      failedAttempts: nextFailed,
    };
  }

  // Under threshold: persist updated failure count on the matching device record
  if (existing) {
    await db.authDeviceLockout.update({
      where: { id: existing.id },
      data: {
        ipUaHash: identity.ipUaHash,
        deviceLabel: identity.deviceLabel,
        ip: identity.ip,
        userAgent: identity.userAgent,
        lastPortal: args.portal,
        lastAttemptedEmail: cleanEmail || existing.lastAttemptedEmail || '',
        attemptDetailsJson: nextDetails as unknown as Prisma.InputJsonValue,
      },
    });
  }

  return {
    lockedNow: false,
    remainingAttempts: Math.max(0, LOCKOUT_THRESHOLD - nextFailed),
    failedAttempts: nextFailed,
  };
}

export async function recordSuccessfulLoginOnDevice(): Promise<void> {
  const identity = await resolveDeviceIdentity({ allowSetCookie: true });
  const orConditions: Prisma.AuthDeviceLockoutWhereInput[] = [
    { deviceKey: identity.deviceKey },
    { ipUaHash: identity.ipUaHash },
  ];
  if (identity.ip) {
    orConditions.push({ ip: identity.ip });
  }
  await db.authDeviceLockout
    .updateMany({
      where: { OR: orConditions },
      data: {
        failedAttempts: 0,
        wrongPasswordCount: 0,
        wrongPinCount: 0,
        lockoutLevel: 0,
        lockedUntil: null,
      },
    })
    .catch(() => {});
}

export async function unlockDeviceLockoutRecord(
  lockoutId: string,
  admin: StaffActor
): Promise<{ id: string; ip: string; deviceLabel: string }> {
  const existing = await db.authDeviceLockout.findUnique({
    where: { id: lockoutId },
  });
  if (!existing) {
    throw new Error('Device lockout record not found');
  }

  const now = new Date();
  const orConditions: Prisma.AuthDeviceLockoutWhereInput[] = [{ id: existing.id }];
  if (existing.ipUaHash) orConditions.push({ ipUaHash: existing.ipUaHash });
  if (existing.ip) orConditions.push({ ip: existing.ip });

  await db.authDeviceLockout.updateMany({
    where: { OR: orConditions },
    data: {
      lockedUntil: null,
      failedAttempts: 0,
      wrongPasswordCount: 0,
      wrongPinCount: 0,
      lockoutLevel: 0,
      unlockedByStaffId: admin.id,
      unlockedByStaffName: admin.name,
      unlockedAt: now,
    },
  });

  return {
    id: existing.id,
    ip: existing.ip,
    deviceLabel: existing.deviceLabel,
  };
}
