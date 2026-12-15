import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { checkRateLimit } from '@/lib/ratelimit';
import { constantTimeEqual } from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';

/**
 * Lightweight, privacy-safe active order status endpoint for the floating order indicator.
 * Requires valid signed tracking token (constant-time verified) so customers can ONLY view
 * their own verified active order.
 */
export async function GET(req: NextRequest) {
  const ip =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  try {
    await checkRateLimit('track', `active-status:${ip}`);
  } catch {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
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
