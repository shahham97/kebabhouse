import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { z } from 'zod';
import { db } from '@/lib/db';
import { signTrackingToken } from '@/lib/auth';
import { getResolvedPaymentSecrets } from '@/lib/secrets';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const intentRequestSchema = z.object({
  publicId: z.string().trim().min(4).max(80),
  trackingToken: z.string().trim().min(8).max(200),
});

export async function POST(req: NextRequest) {
  const secrets = await getResolvedPaymentSecrets();
  const stripeKey = secrets.stripeSecretKey;
  if (!stripeKey) {
    return NextResponse.json(
      { error: 'Stripe is not configured on this environment' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = intentRequestSchema.safeParse(body);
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
      customerEmail: true,
      customerName: true,
      customerPhone: true,
      deliveryAddress: true,
      deliverySuburb: true,
      deliveryPostcode: true,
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
      { error: `Order cannot accept online payment in status ${order.status}` },
      { status: 409 }
    );
  }

  if (order.totalCents <= 0) {
    return NextResponse.json({ error: 'Order total must be greater than $0.00' }, { status: 400 });
  }

  const stripe = new Stripe(stripeKey);

  // Automatic payment methods in AUD enables Cards (Visa/Mastercard), Apple Pay,
  // Google Pay, Link, and Afterpay natively as configured in Stripe Dashboard -> Payment Methods.
  // Include shipping info (delivery address or store pickup address) so Afterpay is always eligible.
  const intent = await stripe.paymentIntents.create(
    {
      amount: order.totalCents,
      currency: 'aud',
      automatic_payment_methods: { enabled: true },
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
      },
    },
    {
      idempotencyKey: `pi_${order.id}_${order.totalCents}`,
    }
  );

  return NextResponse.json({
    clientSecret: intent.client_secret,
    paymentIntentId: intent.id,
    amountCents: order.totalCents,
    currency: 'aud',
  });
}
