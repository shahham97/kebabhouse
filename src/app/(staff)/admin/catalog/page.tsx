import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminCatalog } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { CatalogManager } from '@/components/admin/CatalogManager';
import { ModifiersManager } from '@/components/admin/ModifiersManager';

export default async function AdminCatalogPage() {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('catalog.manage')) {
    return <AccessDenied permission="catalog.manage" />;
  }

  const data = await getAdminCatalog(actor.storeId);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Catalogue &amp; Stock</p>
        <h1 className="font-display text-3xl font-bold text-char">Catalogue &amp; Menu</h1>
        <p className="mt-1 text-sm text-smoke">
          Manage categories, products, variants, pricing, GST codes, and sold-out flags.
        </p>
      </div>

      {!data.inventoryTrackingEnabled && (
        <div className="rounded-2xl border border-herb/30 bg-herb/10 px-4 py-3 text-xs font-semibold text-herb">
          Simple Stock Mode Active — Ingredient tracking &amp; auto-deduction are disabled. Use the
          In Stock / Out of Stock toggles directly on single-variant products and each variant of
          multi-variant products.
        </div>
      )}

      <CatalogManager data={data} />

      <ModifiersManager
        modifierGroups={data.modifierGroups}
        categories={data.categories.map((c) => ({
          id: c.id,
          name: c.name,
          productCount: c.productCount,
        }))}
      />
    </div>
  );
}
