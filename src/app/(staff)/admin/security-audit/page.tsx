import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getSecurityAuditWorkspaceData } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { SecurityAuditWorkspace } from '@/components/admin/SecurityAuditWorkspace';

export const dynamic = 'force-dynamic';

export default async function AdminSecurityAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('audit.view')) {
    return <AccessDenied permission="audit.view" />;
  }

  const [data, sp] = await Promise.all([
    getSecurityAuditWorkspaceData(actor.storeId),
    searchParams,
  ]);

  return (
    <SecurityAuditWorkspace
      logs={data.logs}
      staffAccounts={data.staffAccounts}
      deviceLockouts={data.deviceLockouts}
      adminNotificationEmail={data.adminNotificationEmail}
      isSuperAdmin={actor.isSuperAdmin}
      canManagePins={actor.isSuperAdmin || actor.permissions.has('staff.manage')}
      initialTab={sp.tab}
    />
  );
}
