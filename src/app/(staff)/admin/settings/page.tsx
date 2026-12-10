import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminSettings } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { SettingsWorkspace } from '@/components/admin/SettingsWorkspace';

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('settings.manage')) {
    return <AccessDenied permission="settings.manage" />;
  }

  const [data, sp] = await Promise.all([
    getAdminSettings(actor.storeId),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">System</p>
        <h1 className="font-display text-3xl font-bold text-char">Store &amp; Branding Settings</h1>
        <p className="mt-1 text-sm text-smoke">
          Configure Australian ABN/GST rules, payment gateways, modules, storefront display, and delivery zones.
        </p>
      </div>

      <SettingsWorkspace data={data} initialTab={sp.tab} />
    </div>
  );
}
