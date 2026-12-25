import React from 'react';
import { getResolvedPaymentSecrets } from '@/lib/secrets';
import {
  getCheckoutUpsellOffers,
  getStorefrontContext,
} from '@/modules/storefront/queries';
import { CheckoutForm } from '@/components/storefront/CheckoutForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Checkout',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ coupon?: string }>;
}) {
  const [params, ctx, upsellOffers] = await Promise.all([
    searchParams,
    getStorefrontContext(),
    getCheckoutUpsellOffers(),
  ]);

  const paymentSecrets = await getResolvedPaymentSecrets(ctx.store.id);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="mb-6 sm:mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
          Star Kebab House Gungahlin
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
          Checkout
        </h1>
      </div>

      <CheckoutForm
        store={{
          name: ctx.store.name,
          address: ctx.store.address,
          phone: ctx.store.phone,
          timezone: ctx.store.timezone,
          gstRatePct: ctx.store.gstRatePct,
          gstRegistered: ctx.store.gstRegistered,
          cardSurchargeBps: ctx.store.cardSurchargeBps,
          onlinePaused: ctx.store.onlinePaused,
          pauseMessage: ctx.store.pauseMessage,
          pauseResumeAt: ctx.store.pauseResumeAt
            ? new Date(ctx.store.pauseResumeAt).toISOString()
            : null,
        }}
        onlineOrderingControl={ctx.featureConfig.onlineOrderingControl}
        serverNowIso={new Date().toISOString()}
        initialCouponCode={params.coupon ?? ''}
        hasLiveStripe={Boolean(
          paymentSecrets.stripeSecretKey && paymentSecrets.stripePublishableKey
        )}
        stripePublishableKey={paymentSecrets.stripePublishableKey}
        checkoutPromoPopup={ctx.featureConfig.checkoutPromoPopup}
        upsellOffers={upsellOffers}
        showGstNote={ctx.featureConfig.siteFormat.showGstNote}
        freeDeliveryConfig={ctx.featureConfig.freeDelivery}
        deliveryZones={ctx.deliveryZones.map((z) => ({
          id: z.id,
          name: z.name,
          postcodes: z.postcodes,
          feeCents: z.feeCents,
          minOrderCents: z.minOrderCents,
          travelMinutes: z.travelMinutes,
        }))}
      />
    </div>
  );
}
