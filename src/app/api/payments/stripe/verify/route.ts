import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { z } from 'zod';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { checkRateLimit } from '@/lib/ratelimit';
import { confirmWebOrderPayment } from '@/modules/orders/service';
import { extractStripePaymentLabel } from '@/modules/orders/payment-helpers';
import {
  constantTimeEqual,
  verifyStripePaymentIntentForOrder,
} from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const verifySchema = z.object({
  publicId: z.string().trim().min(4).max(80),
  trackingToken: z.string().trim().min(8).max(200),
  paymentIntentId: z.string().trim().min(6).max(120),
});

/**
 * Server-side Stripe PaymentIntent verification endpoint.
 * Called immediately after client-side stripe.confirmPayment() resolves
 * so the backend independently verifies payment status, currency, amount,
 * and order metadata directly with Stripe before confirming the order.
 */
export async function POST(req: NextRequest) {
  const ip =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  try {
    await checkRateLimit('checkout', `stripe-verify:${ip}`);
  } catch {
    return NextResponse.json({ error: 'Too many verification requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Unable to verify payment details. Please try again.' },
      { status: 400 }
    );
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Unable to verify payment details. Please try again.' },
      { status: 400 }
    );
  }

  const { publicId, trackingToken, paymentIntentId } = parsed.data;
  const order = await db.order.findUnique({
    where: { publicId },
    select: {
      id: true,
      storeId: true,
      publicId: true,
      status: true,
      paymentStatus: true,
      totalCents: true,
      store: { select: { currency: true } },
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'We could not locate this order.' }, { status: 404 });
  }

  if (!constantTimeEqual(trackingToken, signTrackingToken(order.publicId))) {
    return NextResponse.json({ error: 'Unable to authorise this request.' }, { status: 403 });
  }

  if (order.paymentStatus === 'PAID') {
    return NextResponse.json({ verified: true, paymentStatus: 'PAID', status: order.status });
  }

  const secrets = await getResolvedPaymentSecrets(order.storeId);
  if (!secrets.stripeSecretKey) {
    return NextResponse.json(
      { error: 'Online payment verification is temporarily unavailable.' },
      { status: 503 }
    );
  }

  const stripe = new Stripe(secrets.stripeSecretKey);
  let pi: Stripe.Response<Stripe.PaymentIntent>;
  try {
    try {
      pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
        expand: ['latest_charge'],
      });
    } catch {
      // Fallback without expand in case a restricted key lacks Charges:Read
      pi = await stripe.paymentIntents.retrieve(paymentIntentId);
    }
  } catch (err) {
    console.error('[stripe-verify] Failed to retrieve PaymentIntent:', err);
    return NextResponse.json(
      {
        verified: false,
        error: 'Unable to verify payment right now. Your order will confirm automatically via webhook.',
      },
      { status: 502 }
    );
  }

  const verification = verifyStripePaymentIntentForOrder({
    expectedOrderId: order.id,
    expectedAmountCents: order.totalCents,
    expectedCurrency: order.store.currency || 'aud',
    piStatus: pi.status,
    piCurrency: pi.currency,
    piAmountReceived: pi.amount_received,
    piAmount: pi.amount,
    piMetadataOrderId: pi.metadata?.orderId,
  });

  if (!verification.ok) {
    console.error('[stripe-verify] Payment verification rejected:', {
      orderId: order.id,
      reason: verification.reason,
    });
    return NextResponse.json(
      {
        verified: false,
        error: 'We could not confirm your payment yet. Please check your order status or try again.',
      },
      { status: 400 }
    );
  }

  const latestCharge =
    pi.latest_charge && typeof pi.latest_charge !== 'string' ? pi.latest_charge : null;
  const { brand, last4 } = extractStripePaymentLabel(
    latestCharge?.payment_method_details as Parameters<typeof extractStripePaymentLabel>[0]
  );

  const confirmed = await confirmWebOrderPayment({
    orderId: order.id,
    amountCents: verification.verifiedAmountCents,
    method: 'CARD_ONLINE',
    stripePiId: pi.id,
    cardBrand: brand,
    cardLast4: last4,
    actorName: 'Stripe Server Verify',
    idempotencyKey: `stripe:${pi.id}`,
  });

  return NextResponse.json({
    verified: true,
    paymentStatus: confirmed.paymentStatus,
    status: confirmed.status,
  });
}
