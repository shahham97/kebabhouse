import React from 'react';
import Link from 'next/link';
import Stripe from 'stripe';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { getStaffActor } from '@/lib/auth';
import { getOrderForTracking } from '@/modules/storefront/queries';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { confirmWebOrderPayment } from '@/modules/orders/service';
import { extractStripePaymentLabel } from '@/modules/orders/payment-helpers';
import { verifyStripePaymentIntentForOrder } from '@/modules/orders/payment-security';
import { LiveOrderTracker } from '@/components/storefront/LiveOrderTracker';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Live Order Tracker',
};

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{
    t?: string;
    token?: string;
    placed?: string;
    payment_intent?: string;
    redirect_status?: string;
  }>;
}) {
  const [
    { publicId },
    { t, token, placed, payment_intent: paymentIntentId, redirect_status: redirectStatus },
  ] = await Promise.all([params, searchParams]);
  const trackingToken = (t || token || '').trim() || undefined;
  let order = await getOrderForTracking(publicId, trackingToken);

  // Handle redirect-based Stripe payments (e.g. 3DS, Apple Pay/Google Pay return) idempotently
  if (
    order &&
    order.status === 'PENDING_PAYMENT' &&
    paymentIntentId &&
    redirectStatus === 'succeeded'
  ) {
    try {
      const secrets = await getResolvedPaymentSecrets(order.store.id);
      if (secrets.stripeSecretKey) {
        const stripe = new Stripe(secrets.stripeSecretKey);
        let pi: Stripe.Response<Stripe.PaymentIntent>;
        try {
          pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
            expand: ['latest_charge'],
          });
        } catch {
          pi = await stripe.paymentIntents.retrieve(paymentIntentId);
        }
        const verification = verifyStripePaymentIntentForOrder({
          expectedOrderId: order.id,
          expectedAmountCents: order.totalCents,
          expectedCurrency: 'aud',
          piStatus: pi.status,
          piCurrency: pi.currency,
          piAmountReceived: pi.amount_received,
          piAmount: pi.amount,
          piMetadataOrderId: pi.metadata?.orderId,
        });
        if (verification.ok) {
          const latestCharge =
            pi.latest_charge && typeof pi.latest_charge !== 'string' ? pi.latest_charge : null;
          const { brand, last4 } = extractStripePaymentLabel(
            latestCharge?.payment_method_details as Parameters<typeof extractStripePaymentLabel>[0]
          );
          await confirmWebOrderPayment({
            orderId: order.id,
            amountCents: verification.verifiedAmountCents,
            method: 'CARD_ONLINE',
            stripePiId: pi.id,
            cardBrand: brand,
            cardLast4: last4,
            actorName: 'Stripe Redirect Return',
            idempotencyKey: `stripe:${pi.id}`,
          });
          order = await getOrderForTracking(publicId, trackingToken);
        }
      }
    } catch {
      // Webhook will still confirm asynchronously if redirect check fails
    }
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-chilli/10 text-chilli">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold uppercase text-char">
          Order Not Found
        </h1>
        <p className="text-sm text-smoke">
          This tracking link is invalid or you do not have permission to view this order.
        </p>
        <Link
          href="/menu"
          className="inline-flex items-center rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
        >
          Back to Menu
        </Link>
      </div>
    );
  }

  // Expire public email tracking links once the order is completed/finalized
  const TERMINAL_TRACK_STATUSES = new Set([
    'COMPLETED',
    'COLLECTED',
    'SERVED',
    'CANCELLED',
    'REFUNDED',
  ]);
  if (TERMINAL_TRACK_STATUSES.has(order.status)) {
    const staff = await getStaffActor();
    if (!staff) {
      return (
        <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-herb/15 text-herb">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-extrabold uppercase text-char">
            Tracking Link Expired
          </h1>
          <p className="text-sm text-smoke leading-relaxed">
            Order <span className="font-mono font-bold text-char">{order.number}</span> has been{' '}
            {order.status.toLowerCase().replaceAll('_', ' ')}. For your privacy, live tracking links
            automatically expire once an order is complete.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/menu"
              className="inline-flex items-center rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
            >
              Order Again
            </Link>
            <Link
              href="/"
              className="inline-flex items-center rounded-full border border-border-warm bg-white px-6 py-3 text-sm font-bold text-char hover:border-ember hover:text-ember transition"
            >
              Back to Home
            </Link>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
      <LiveOrderTracker
        justPlaced={placed === '1' || redirectStatus === 'succeeded'}
        trackingToken={trackingToken}
        order={{
          publicId: order.publicId,
          number: order.number,
          status: order.status,
          paymentStatus: order.paymentStatus,
          fulfilment: order.fulfilment,
          timing: order.timing,
          scheduledFor: order.scheduledFor ? order.scheduledFor.toISOString() : null,
          promisedAt: order.promisedAt.toISOString(),
          createdAt: order.createdAt.toISOString(),
          customerName: order.customerName,
          deliveryAddress: order.deliveryAddress,
          deliverySuburb: order.deliverySuburb,
          deliveryPostcode: order.deliveryPostcode,
          driverName: order.driverName,
          notes: order.notes,
          subtotalCents: order.subtotalCents,
          discountCents: order.discountCents,
          couponCode: order.couponCode,
          deliveryFeeCents: order.deliveryFeeCents,
          surchargeCents: order.surchargeCents,
          gstCents: order.gstCents,
          totalCents: order.totalCents,
          store: order.store,
          items: order.items.map((i) => ({
            id: i.id,
            productName: i.productName,
            variantName: i.variantName,
            quantity: i.quantity,
            lineTotalCents: i.lineTotalCents,
            notes: i.notes,
            modifiers: Array.isArray(i.modifiersJson)
              ? (i.modifiersJson as Array<{ optionName?: string; priceDeltaCents?: number }>).map(
                  (m) => ({
                    optionName: m.optionName ?? '',
                    priceDeltaCents: m.priceDeltaCents ?? 0,
                  })
                )
              : [],
          })),
          statusHistory: order.statusHistory.map((h) => ({
            id: h.id,
            toState: h.toState,
            note: h.note,
            createdAt: h.createdAt.toISOString(),
          })),
        }}
      />
    </div>
  );
}
