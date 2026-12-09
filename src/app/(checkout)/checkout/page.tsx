import React from 'react';
import { getCustomerActor } from '@/lib/auth';
import { db } from '@/lib/db';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import { getActiveCoupons, getStorefrontContext } from '@/modules/storefront/queries';
import { CheckoutForm } from '@/components/storefront/CheckoutForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Checkout',
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ coupon?: string }>;
}) {
  const [params, ctx, customerActor, activeCoupons] = await Promise.all([
    searchParams,
    getStorefrontContext(),
    getCustomerActor(),
    getActiveCoupons(),
  ]);

  const paymentSecrets = await getResolvedPaymentSecrets(ctx.store.id);

  let customerDefaults: { name: string; email: string; phone: string } | null = null;
  if (customerActor) {
    const cust = await db.customer.findUnique({
      where: { id: customerActor.id },
      select: { name: true, email: true, phone: true },
    });
    if (cust) customerDefaults = cust;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
          Star Kebab House Gungahlin
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
          Checkout
        </h1>
      </div>

      <CheckoutForm
        store={{
          name: ctx.store.name,
          address: ctx.store.address,
          gstRatePct: ctx.store.gstRatePct,
          gstRegistered: ctx.store.gstRegistered,
          cardSurchargeBps: ctx.store.cardSurchargeBps,
          onlinePaused: ctx.store.onlinePaused,
          pauseMessage: ctx.store.pauseMessage,
        }}
        initialCouponCode={params.coupon ?? ''}
        customerDefaults={customerDefaults}
        hasLiveStripe={Boolean(
          paymentSecrets.stripeSecretKey && paymentSecrets.stripePublishableKey
        )}
        stripePublishableKey={paymentSecrets.stripePublishableKey}
        hasLivePayPal={Boolean(
          paymentSecrets.paypalClientId && paymentSecrets.paypalClientSecret
        )}
        paypalClientId={paymentSecrets.paypalClientId}
        checkoutPromoPopup={ctx.featureConfig.checkoutPromoPopup}
        showGstNote={ctx.featureConfig.siteFormat.showGstNote}
        activeCoupons={activeCoupons.map((c) => ({
          id: c.id,
          code: c.code,
          kind: c.kind as 'PERCENT' | 'FIXED',
          value: c.value,
          minSpendCents: c.minSpendCents,
        }))}
      />
    </div>
  );
}
