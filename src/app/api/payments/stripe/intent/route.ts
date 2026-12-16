import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { z } from 'zod';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { checkRateLimit } from '@/lib/ratelimit';
import { constantTimeEqual } from '@/modules/orders/payment-security';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const intentRequestSchema = z.object({
  publicId: z.string().trim().min(4).max(80),
  trackingToken: z.string().trim().min(8).max(200),
  preferredMethod: z.enum(['CARD', 'AFTERPAY', 'WALLET', 'AUTO']).optional().default('AUTO'),
});

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  try {
    await checkRateLimit('checkout', `stripe-intent:${ip}`);
  } catch {
    return NextResponse.json(
      { error: 'Too many payment initialization requests. Please wait a moment.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Unable to process your payment request. Please refresh and try again.' },
      { status: 400 }
    );
  }

  const parsed = intentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Unable to verify your order details. Please review and try again.' },
      { status: 400 }
    );
  }

  const { publicId, trackingToken, preferredMethod } = parsed.data;
  const order = await db.order.findUnique({
    where: { publicId },
    select: {
      id: true,
      storeId: true,
      publicId: true,
      number: true,
      status: true,
      paymentStatus: true,
      totalCents: true,
      customerEmail: true,
      customerName: true,
      customerPhone: true,
      deliveryAddress: true,
      deliverySuburb: true,
      deliveryPostcode: true,
      store: { select: { currency: true } },
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'We could not locate this order.' }, { status: 404 });
  }

  const expectedToken = signTrackingToken(order.publicId);
  if (!constantTimeEqual(trackingToken, expectedToken)) {
    return NextResponse.json(
      { error: 'We could not authorise this payment request.' },
      { status: 403 }
    );
  }

  if (order.paymentStatus === 'PAID') {
    return NextResponse.json({ error: 'This order has already been paid.' }, { status: 409 });
  }

  if (order.status !== 'PENDING_PAYMENT') {
    return NextResponse.json(
      { error: 'This order is no longer eligible for online payment.' },
      { status: 409 }
    );
  }

  if (order.totalCents <= 0) {
    return NextResponse.json(
      { error: 'Unable to process online payment for this order.' },
      { status: 400 }
    );
  }

  const secrets = await getResolvedPaymentSecrets(order.storeId);
  const stripeKey = secrets.stripeSecretKey;
  if (!stripeKey) {
    return NextResponse.json(
      { error: 'Online card payments are temporarily unavailable. Please choose another payment option.' },
      { status: 503 }
    );
  }

  const stripe = new Stripe(stripeKey);
  const currency = (order.store.currency || 'AUD').toLowerCase();

  // Strictly scope PaymentIntent payment_method_types when a specific method is locked
  // so Card and Afterpay flows cannot override or conflict with each other.
  const methodConfig: Pick<
    Stripe.PaymentIntentCreateParams,
    'payment_method_types' | 'automatic_payment_methods'
  > =
    preferredMethod === 'CARD'
      ? { payment_method_types: ['card'] }
      : preferredMethod === 'AFTERPAY'
        ? { payment_method_types: ['afterpay_clearpay'] }
        : { automatic_payment_methods: { enabled: true } };

  try {
    const intent = await stripe.paymentIntents.create(
      {
        amount: order.totalCents,
        currency,
        ...methodConfig,
        receipt_email: order.customerEmail || undefined,
        description: `Star Kebab Order ${order.number}`,
        shipping: {
          name: order.customerName || 'Star Kebab Customer',
          phone: order.customerPhone || undefined,
          address: {
            line1: order.deliveryAddress || 'Shop 9, 33 Hibberson St',
            city: order.deliverySuburb || 'Gungahlin',
            state: 'ACT',
            postal_code: order.deliveryPostcode || '2912',
            country: 'AU',
          },
        },
        metadata: {
          orderId: order.id,
          publicId: order.publicId,
          orderNumber: order.number,
          storeId: order.storeId,
          preferredMethod,
        },
      },
      {
        idempotencyKey: `pi_${order.id}_${order.totalCents}_${currency}_${preferredMethod}`,
      }
    );

    return NextResponse.json({
      clientSecret: intent.client_secret,
      paymentIntentId: intent.id,
      amountCents: order.totalCents,
      currency,
    });
  } catch (err) {
    console.error('[stripe-intent] Failed to create PaymentIntent:', err);
    return NextResponse.json(
      {
        error:
          'Unable to initialize online payment right now. Please try again or choose Pay on Pickup.',
      },
      { status: 502 }
    );
  }
}
