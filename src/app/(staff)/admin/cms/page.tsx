import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminCms } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { CmsWorkspace } from '@/components/admin/CmsWorkspace';

export default async function AdminCmsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('cms.manage')) {
    return <AccessDenied permission="cms.manage" />;
  }

  const [data, sp] = await Promise.all([
    getAdminCms(actor.storeId),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">System</p>
        <h1 className="font-display text-3xl font-bold text-char">Website &amp; CMS</h1>
        <p className="mt-1 text-sm text-smoke">
          Manage storefront announcement banners, navigation links, and hero media.
        </p>
      </div>

      <CmsWorkspace
        announcements={data.announcements}
        navItems={data.navItems}
        heroImageUrl={data.storeBranding.heroImageUrl}
        popularCategories={data.popularCategories}
        menuCategories={data.menuCategories}
        initialTab={sp.tab}
      />
    </div>
  );
}
