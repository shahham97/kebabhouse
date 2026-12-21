import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminCatalog } from '@/modules/admin/queries';
import { getBanquetComponentsAdminData } from '@/modules/kitchen/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { CatalogWorkspace } from '@/components/admin/CatalogWorkspace';
import { BanquetComponentsPanel } from '@/components/admin/BanquetComponentsPanel';

export default async function AdminCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('catalog.manage')) {
    return <AccessDenied permission="catalog.manage" />;
  }

  const [data, banquetComponentsData, sp] = await Promise.all([
    getAdminCatalog(actor.storeId),
    getBanquetComponentsAdminData(actor.storeId),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Catalogue &amp; Stock</p>
        <h1 className="font-display text-3xl font-bold text-char">Catalogue &amp; Menu</h1>
        <p className="mt-1 text-sm text-smoke">
          Manage categories, products, variants, modifiers, GST codes, and sold-out flags.
        </p>
      </div>

      {!data.inventoryTrackingEnabled && (
        <div className="rounded-2xl border border-herb/30 bg-herb/10 px-4 py-3 text-xs font-semibold text-herb">
          Simple Stock Mode Active — Ingredient tracking &amp; auto-deduction are disabled. Use the
          In Stock / Out of Stock toggles directly on single-variant products and each variant of
          multi-variant products.
        </div>
      )}

      <CatalogWorkspace
        data={data}
        modifierGroups={data.modifierGroups}
        initialTab={sp.tab}
      />

      <BanquetComponentsPanel data={banquetComponentsData} />
    </div>
  );
}
