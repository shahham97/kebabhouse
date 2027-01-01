import React from 'react';
import { getStaffActor } from '@/lib/auth';
import { getPublicSpendRewardForStorefront, getStorefrontContext } from '@/modules/storefront/queries';
import { getPublicMealUpsellData } from '@/modules/meal-upsell/queries';
import { CartProvider } from '@/components/storefront/CartProvider';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';
import { RouteTransitionLoader } from '@/components/storefront/RouteTransitionLoader';
import { StaffOrderNotifier } from '@/components/staff/StaffOrderNotifier';

export const dynamic = 'force-dynamic';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [ctx, staff, spendReward] = await Promise.all([
    getStorefrontContext(),
    getStaffActor(),
    getPublicSpendRewardForStorefront(),
  ]);

  const mealUpsellData = await getPublicMealUpsellData(ctx.store.id);

  const staffOrdersHref =
    staff && (staff.isSuperAdmin || staff.permissions.has('till.use') || staff.permissions.has('orders.view'))
      ? '/till'
      : '/station/all';

  return (
    <CartProvider
      mealUpsellData={mealUpsellData}
      freeDeliveryConfig={ctx.featureConfig.freeDelivery}
      spendReward={spendReward}
    >
      {staff && (
        <StaffOrderNotifier
          storeId={staff.storeId}
          roleName={staff.roleName}
          ordersHref={staffOrdersHref}
          staffId={staff.id}
          canHandleReadyOrders={
            staff.isSuperAdmin ||
            staff.permissions.has('orders.serve') ||
            staff.permissions.has('orders.dispatch') ||
            staff.permissions.has('till.use') ||
            staff.permissions.has('orders.view')
          }
          screenType="storefront"
        />
      )}
      <RouteTransitionLoader />
      <div className="flex min-h-screen flex-col bg-cream text-char">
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
