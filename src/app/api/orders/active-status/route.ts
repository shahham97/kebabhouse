import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { checkRateLimit } from '@/lib/ratelimit';
import { constantTimeEqual } from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';

const INACTIVE_STATUSES = new Set([
  'PENDING_PAYMENT',
  'COMPLETED',
  'COLLECTED',
  'SERVED',
  'CANCELLED',
  'REFUNDED',
]);

// Short negative cache per IP to avoid hitting MySQL auditLog on every new visitor page load
const IP_MISS_TTL_MS = 15_000;
const globalForActiveStatus = globalThis as unknown as {
  skActiveStatusMissCache?: Map<string, number>;
};
const ipMissCache = (globalForActiveStatus.skActiveStatusMissCache ??= new Map<string, number>());

function isIpRecentlyEmpty(ip: string): boolean {
  const expiresAt = ipMissCache.get(ip);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    ipMissCache.delete(ip);
    return false;
  }
  return true;
}

function markIpEmpty(ip: string): void {
  if (ipMissCache.size > 1000) {
    const now = Date.now();
    for (const [k, exp] of ipMissCache.entries()) {
      if (exp <= now) ipMissCache.delete(k);
    }
  }
  ipMissCache.set(ip, Date.now() + IP_MISS_TTL_MS);
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim().replace(/^::ffff:/i, '');
  if (trimmed === '::1') return '127.0.0.1';
  return trimmed;
}

function extractClientIp(req: NextRequest): string {
  const fromHeaders =
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '';
  if (fromHeaders) return normalizeIp(fromHeaders);
  const host = (req.headers.get('host') || '').toLowerCase();
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    return '127.0.0.1';
  }
  return 'unknown';
}

/**
 * Lightweight, privacy-safe active order status endpoint for the left-edge order indicator.
 * Supports:
 * 1) Verified tracking token lookup (?publicId=...&t=...)
 * 2) Device IP recovery (?byIp=1) ONLY for the most recent incomplete order placed from
 *    this IP within the last 6 hours (returns zero customer PII).
 */
export async function GET(req: NextRequest) {
  const ip = extractClientIp(req);
  try {
    await checkRateLimit('track', `active-status:${ip}`);
  } catch {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const byIp = req.nextUrl.searchParams.get('byIp') === '1';

  if (byIp) {
    if (!ip || ip === 'unknown') {
      return NextResponse.json(
        { active: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (isIpRecentlyEmpty(ip)) {
      return NextResponse.json(
        { active: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const recentLogs = await db.auditLog.findMany({
      where: {
        action: 'WEB_ORDER_IP',
        ip,
        createdAt: { gte: sixHoursAgo },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { entityId: true },
    });

    if (recentLogs.length === 0) {
      markIpEmpty(ip);
      return NextResponse.json(
        { active: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const publicIds = [...new Set(recentLogs.map((l) => l.entityId).filter(Boolean))];
    const orders = await db.order.findMany({
      where: { publicId: { in: publicIds } },
      orderBy: { createdAt: 'desc' },
      select: {
        publicId: true,
        number: true,
        status: true,
        paymentStatus: true,
        fulfilment: true,
        promisedAt: true,
        updatedAt: true,
      },
    });

    const latestOrder = orders[0];
    if (!latestOrder || INACTIVE_STATUSES.has(latestOrder.status)) {
      return NextResponse.json(
        { active: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json(
      {
        active: true,
        publicId: latestOrder.publicId,
        number: latestOrder.number,
        trackingToken: signTrackingToken(latestOrder.publicId),
        status: latestOrder.status,
        paymentStatus: latestOrder.paymentStatus,
        fulfilment: latestOrder.fulfilment,
        promisedAt: latestOrder.promisedAt.toISOString(),
        updatedAt: latestOrder.updatedAt.toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const publicId = (req.nextUrl.searchParams.get('publicId') || '').trim();
  const token = (req.nextUrl.searchParams.get('t') || '').trim();

  if (!publicId || !token) {
    return NextResponse.json({ error: 'Missing order reference' }, { status: 400 });
  }

  if (!constantTimeEqual(token, signTrackingToken(publicId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const order = await db.order.findUnique({
    where: { publicId },
    select: {
      publicId: true,
      number: true,
      status: true,
      paymentStatus: true,
      fulfilment: true,
      promisedAt: true,
      updatedAt: true,
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  return NextResponse.json(
    {
      publicId: order.publicId,
      number: order.number,
      status: order.status,
      paymentStatus: order.paymentStatus,
      fulfilment: order.fulfilment,
      promisedAt: order.promisedAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
