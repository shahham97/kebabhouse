import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Boxes, Settings } from 'lucide-react';
import { getStaffActor } from '@/lib/auth';
import { getAdminInventory, getStoreFeatureConfigForAdmin } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { InventoryManager } from '@/components/admin/InventoryManager';

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('inventory.view')) {
    return <AccessDenied permission="inventory.view" />;
  }

  const featureConfig = await getStoreFeatureConfigForAdmin(actor.storeId);
  if (!featureConfig.inventoryTrackingEnabled) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-border-warm bg-white p-8 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cream-deep text-smoke">
          <Boxes className="h-7 w-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-char">
          Ingredients &amp; Inventory Tracking Is Disabled
        </h1>
        <p className="text-sm text-smoke">
          Simple Stock In / Stock Out mode is active. Automatic ingredient deduction and recipe
          tracking are completely disabled. Manage product and variant availability directly from{' '}
          <Link href="/admin/catalog" className="font-semibold text-ember hover:underline">
            Catalogue &amp; Menu
          </Link>
          .
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/admin/catalog"
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-4 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark"
          >
            Go to Catalogue &amp; Menu
          </Link>
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-border-warm bg-cream px-4 py-2.5 text-sm font-semibold text-char hover:bg-cream-deep"
          >
            <Settings className="h-4 w-4" />
            Store Settings
          </Link>
        </div>
      </div>
    );
  }

  const [data, sp] = await Promise.all([
    getAdminInventory(actor.storeId),
    searchParams,
  ]);
  const canAdjust = actor.isSuperAdmin || actor.permissions.has('inventory.adjust');

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Catalogue &amp; Stock</p>
        <h1 className="font-display text-3xl font-bold text-char">Inventory &amp; Recipes</h1>
        <p className="mt-1 text-sm text-smoke">
          Track stock on hand, log waste or stocktake counts, and link recipe deductions to menu variants.
        </p>
      </div>

      <InventoryManager data={data} canAdjust={canAdjust} initialTab={sp.tab} />
    </div>
  );
}
