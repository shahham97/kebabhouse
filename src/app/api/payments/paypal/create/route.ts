import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { createPayPalOrder, getPayPalConfig } from '@/lib/paypal';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const createPayPalSchema = z.object({
  publicId: z.string().trim().min(4).max(80),
  trackingToken: z.string().trim().min(8).max(200),
});

export async function POST(req: NextRequest) {
  if (!(await getPayPalConfig()).isConfigured) {
    return NextResponse.json(
      { error: 'PayPal is not configured on this environment' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = createPayPalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid request payload' },
      { status: 400 }
    );
  }

  const { publicId, trackingToken } = parsed.data;
  const order = await db.order.findUnique({
    where: { publicId },
    select: {
      id: true,
      publicId: true,
      number: true,
      status: true,
      paymentStatus: true,
      totalCents: true,
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const expectedToken = signTrackingToken(order.publicId);
  if (trackingToken !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized order payment request' }, { status: 403 });
  }

  if (order.paymentStatus === 'PAID') {
    return NextResponse.json({ error: 'Order is already paid' }, { status: 409 });
  }

  if (order.status !== 'PENDING_PAYMENT') {
    return NextResponse.json(
      { error: `Order cannot accept PayPal payment in status ${order.status}` },
      { status: 409 }
    );
  }

  if (order.totalCents <= 0) {
    return NextResponse.json({ error: 'Order total must be greater than $0.00' }, { status: 400 });
  }

  try {
    const ppOrder = await createPayPalOrder({
      amountCents: order.totalCents,
      currency: 'AUD',
      referenceId: order.publicId,
      description: `Star Kebab Order ${order.number}`,
    });

    return NextResponse.json({
      paypalOrderId: ppOrder.paypalOrderId,
      status: ppOrder.status,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create PayPal order';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
