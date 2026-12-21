import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { getDeliveryIntegrationsPageData } from '@/modules/integrations/queries';
import { DeliveryIntegrationsPanel } from '@/components/admin/DeliveryIntegrationsPanel';

export default async function AdminIntegrationsPage() {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('settings.manage')) {
    return <AccessDenied permission="settings.manage" />;
  }

  const data = await getDeliveryIntegrationsPageData(actor.storeId);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">
          Delivery Platforms
        </p>
        <h1 className="font-display text-3xl font-bold text-char">
          Uber Eats &amp; DoorDash Integrations
        </h1>
        <p className="mt-1 text-sm text-smoke">
          Unify Uber Eats and DoorDash orders into your KDS, Till, and Big TV via Square Bridge,
          Deliverect, or Doshii webhooks.
        </p>
      </div>

      <DeliveryIntegrationsPanel data={data} />
    </div>
  );
}
