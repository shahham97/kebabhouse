import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminDealsAndCoupons } from '@/modules/admin/queries';
import { getAdminMealUpsellData } from '@/modules/meal-upsell/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { DealsWorkspace } from '@/components/admin/DealsWorkspace';

export default async function AdminDealsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('deals.manage')) {
    return <AccessDenied permission="deals.manage" />;
  }

  const [data, mealUpsellData, sp] = await Promise.all([
    getAdminDealsAndCoupons(actor.storeId),
    getAdminMealUpsellData(actor.storeId),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Growth &amp; Finance</p>
        <h1 className="font-display text-3xl font-bold text-char">Deals, Coupons &amp; Loyalty</h1>
        <p className="mt-1 text-sm text-smoke">
          Configure paired add-on upsells, combo deals, promo coupons, and loyalty earning rules.
        </p>
      </div>

      <DealsWorkspace
        data={data}
        upsellRules={data.upsellRules}
        categories={data.upsellCategories}
        products={data.upsellProducts}
        mealUpsellData={mealUpsellData}
        initialTab={sp.tab}
      />
    </div>
  );
}
