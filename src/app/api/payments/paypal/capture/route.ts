import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { capturePayPalOrder, getPayPalConfig } from '@/lib/paypal';
import { confirmWebOrderPayment } from '@/modules/orders/service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const capturePayPalSchema = z.object({
  paypalOrderId: z.string().trim().min(4).max(120),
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

  const parsed = capturePayPalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid request payload' },
      { status: 400 }
    );
  }

  const { paypalOrderId, publicId, trackingToken } = parsed.data;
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
    return NextResponse.json({
      ok: true,
      orderId: order.id,
      publicId: order.publicId,
      paymentStatus: 'PAID',
      captureId: paypalOrderId,
    });
  }

  try {
    const captured = await capturePayPalOrder(paypalOrderId);
    if (captured.status !== 'COMPLETED' || !captured.captureId) {
      return NextResponse.json(
        { error: `PayPal payment was not completed (status: ${captured.status})` },
        { status: 402 }
      );
    }

    await confirmWebOrderPayment({
      orderId: order.id,
      amountCents: order.totalCents,
      method: 'PAYPAL',
      providerRef: captured.captureId,
      actorName: 'PayPal Checkout',
      idempotencyKey: `paypal:${captured.captureId}`,
    });

    return NextResponse.json({
      ok: true,
      orderId: order.id,
      publicId: order.publicId,
      paymentStatus: 'PAID',
      captureId: captured.captureId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to capture PayPal payment';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
