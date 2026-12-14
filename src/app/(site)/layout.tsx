import React from 'react';
import { getCustomerActor, getStaffActor } from '@/lib/auth';
import { getActiveCoupons, getStorefrontContext } from '@/modules/storefront/queries';
import { CartProvider } from '@/components/storefront/CartProvider';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';
import { StaffOrderNotifier } from '@/components/staff/StaffOrderNotifier';

export const dynamic = 'force-dynamic';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [ctx, customer, staff, activeCoupons] = await Promise.all([
    getStorefrontContext(),
    getCustomerActor(),
    getStaffActor(),
    getActiveCoupons(),
  ]);

  const staffOrdersHref =
    staff && (staff.isSuperAdmin || staff.permissions.has('orders.view'))
      ? '/admin/orders'
      : staff && staff.permissions.has('till.use')
        ? '/till'
        : '/station/all';

  return (
    <CartProvider
      activeCoupons={activeCoupons.map((c) => ({
        id: c.id,
        code: c.code,
        kind: c.kind as 'PERCENT' | 'FIXED',
        value: c.value,
        minSpendCents: c.minSpendCents,
      }))}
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
          customerName={customer?.name ?? null}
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
