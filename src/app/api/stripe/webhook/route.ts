import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { confirmWebOrderPayment } from '@/modules/orders/service';
import {
  extractStripePaymentLabel,
  type StripePaymentMethodDetailsLike,
} from '@/modules/orders/payment-helpers';
import { verifyStripePaymentIntentForOrder } from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface PaymentIntentPayload {
  id: string;
  status?: string;
  currency?: string;
  amount_received?: number;
  amount?: number;
  last_payment_error?: { message?: string } | null;
  metadata?: Record<string, string | undefined>;
  charges?: {
    data?: Array<{
      payment_method_details?: StripePaymentMethodDetailsLike;
    }>;
  };
}

interface ParsedStripeEvent {
  id: string;
  type: string;
  data: {
    object: PaymentIntentPayload;
  };
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const secrets = await getResolvedPaymentSecrets();
  const webhookSecret = secrets.stripeWebhookSecret;
  const stripeKey = secrets.stripeSecretKey;

  if (!webhookSecret || !stripeKey) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[stripe-webhook] Signing secret or key unavailable in production');
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }
  }

  let event: ParsedStripeEvent;

  if (webhookSecret && stripeKey) {
    const signature = req.headers.get('stripe-signature');
    if (!signature) {
      return NextResponse.json({ error: 'Request could not be verified' }, { status: 400 });
    }
    try {
      const stripe = new Stripe(stripeKey);
      const verified = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
      event = verified as unknown as ParsedStripeEvent;
    } catch (err) {
      console.error('[stripe-webhook] Signature verification failed:', err);
      return NextResponse.json({ error: 'Request could not be verified' }, { status: 400 });
    }
  } else {
    // Non-production local dev fallback only
    try {
      const parsed = JSON.parse(rawBody) as Partial<ParsedStripeEvent>;
      if (!parsed.id || !parsed.type || !parsed.data?.object) {
        return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
      }
      event = parsed as ParsedStripeEvent;
    } catch {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }
  }

  // Idempotent StripeEvent insert
  try {
    await db.stripeEvent.create({
      data: {
        id: event.id,
        type: event.type,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ received: true, duplicate: true });
    }
    throw err;
  }

  const pi = event.data.object;
  const orderId = pi.metadata?.orderId;

  if (event.type === 'payment_intent.succeeded' && orderId) {
    const order = await db.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        totalCents: true,
        paymentStatus: true,
        store: { select: { currency: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ received: true, ignored: 'order_not_found' });
    }

    const verification = verifyStripePaymentIntentForOrder({
      expectedOrderId: order.id,
      expectedAmountCents: order.totalCents,
      expectedCurrency: order.store.currency || 'aud',
      piStatus: pi.status || 'succeeded',
      piCurrency: pi.currency || 'aud',
      piAmountReceived: pi.amount_received,
      piAmount: pi.amount,
      piMetadataOrderId: orderId,
    });

    if (!verification.ok) {
      console.error('[stripe-webhook] Payment verification failed:', {
        orderId,
        piId: pi.id,
        reason: verification.reason,
      });
      return NextResponse.json({ received: true }, { status: 422 });
    }

    const details = pi.charges?.data?.[0]?.payment_method_details;
    const { brand, last4 } = extractStripePaymentLabel(details);

    await confirmWebOrderPayment({
      orderId: order.id,
      amountCents: verification.verifiedAmountCents,
      method: 'CARD_ONLINE',
      stripePiId: pi.id,
      cardBrand: brand,
      cardLast4: last4,
      actorName: 'Stripe Webhook',
      idempotencyKey: `stripe:${pi.id}`,
    });
  } else if (
    (event.type === 'payment_intent.payment_failed' || event.type === 'payment_intent.canceled') &&
    orderId
  ) {
    const order = await db.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true, paymentStatus: true, totalCents: true },
    });

    if (order && order.paymentStatus !== 'PAID') {
      const reason =
        event.type === 'payment_intent.canceled'
          ? 'Stripe PaymentIntent canceled'
          : pi.last_payment_error?.message || 'Stripe payment failed';

      await db.payment
        .create({
          data: {
            orderId: order.id,
            method: 'CARD_ONLINE',
            amountCents: pi.amount ?? order.totalCents,
            stripePiId: pi.id,
            status: 'FAILED',
            reference: reason.slice(0, 120),
            idempotencyKey: `stripe_fail:${event.id}`,
          },
        })
        .catch(() => {});

      await db.orderStatusHistory
        .create({
          data: {
            orderId: order.id,
            fromState: order.status,
            toState: order.status,
            actorType: 'SYSTEM',
            actorName: 'Stripe Webhook',
            note: `Payment attempt unsuccessful: ${reason.slice(0, 200)}`,
          },
        })
        .catch(() => {});
    }
  }

  return NextResponse.json({ received: true, eventId: event.id });
}
