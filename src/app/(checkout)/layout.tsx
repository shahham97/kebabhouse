import React from 'react';
import { getPublicSpendRewardForStorefront, getStorefrontContext } from '@/modules/storefront/queries';
import { CartProvider } from '@/components/storefront/CartProvider';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';
import { RouteTransitionLoader } from '@/components/storefront/RouteTransitionLoader';

export const dynamic = 'force-dynamic';

export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  const [ctx, spendReward] = await Promise.all([
    getStorefrontContext(),
    getPublicSpendRewardForStorefront(),
  ]);

  return (
    <CartProvider freeDeliveryConfig={ctx.featureConfig.freeDelivery} spendReward={spendReward}>
      <RouteTransitionLoader />
      <div className="min-h-screen flex flex-col bg-cream text-char">
        <StoreHeader
          storeName={ctx.store.name}
          announcements={ctx.announcements.map((a) => ({
            id: a.id,
            text: a.text,
            linkHref: a.linkHref,
          }))}
          navItems={ctx.headerNav.map((n) => ({
            id: n.id,
            label: n.label,
            href: n.href,
          }))}
          freeDeliveryConfig={ctx.featureConfig.freeDelivery}
          spendReward={spendReward}
        />
        <main className="flex-1">{children}</main>
        <StoreFooter
          store={ctx.store}
          openingHours={ctx.openingHours}
          supportEmail={ctx.featureConfig.mailConfig.supportEmail}
          footerNav={ctx.footerNav.map((n) => ({
            id: n.id,
            label: n.label,
            href: n.href,
          }))}
        />
      </div>
    </CartProvider>
  );
}
