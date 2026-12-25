import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getOnlineOrderingControlData } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { OnlineOrderingControlPanel } from '@/components/admin/OnlineOrderingControlPanel';

export const dynamic = 'force-dynamic';

export default async function AdminOnlineOrderingPage() {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('settings.manage')) {
    return <AccessDenied permission="settings.manage" />;
  }

  const data = await getOnlineOrderingControlData(actor.storeId);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Operations</p>
        <h1 className="font-display text-3xl font-bold text-char">Online Ordering Control</h1>
        <p className="mt-1 text-sm text-smoke">
          Pause or resume online checkout collectively or individually (Delivery, Pickup, ASAP,
          Pre-Order) and set a dynamic pre-order date &amp; time lower limit. Your storefront and
          menu always remain visible as-is.
        </p>
      </div>

      <OnlineOrderingControlPanel data={data} />
    </div>
  );
}
