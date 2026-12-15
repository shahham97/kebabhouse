import React from 'react';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import {
  getActiveCoupons,
  getCheckoutUpsellOffers,
  getStorefrontContext,
} from '@/modules/storefront/queries';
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
  const [params, ctx, activeCoupons, upsellOffers] = await Promise.all([
    searchParams,
    getStorefrontContext(),
    getActiveCoupons(),
    getCheckoutUpsellOffers(),
  ]);

  const paymentSecrets = await getResolvedPaymentSecrets(ctx.store.id);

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
        hasLiveStripe={Boolean(
          paymentSecrets.stripeSecretKey && paymentSecrets.stripePublishableKey
        )}
        stripePublishableKey={paymentSecrets.stripePublishableKey}
        checkoutPromoPopup={ctx.featureConfig.checkoutPromoPopup}
        upsellOffers={upsellOffers}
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
