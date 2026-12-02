import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { getAdminAuditLogs } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { AuditTrailViewer } from '@/components/admin/AuditTrailViewer';

export const dynamic = 'force-dynamic';

export default async function AdminAuditPage() {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('audit.view')) {
    return <AccessDenied permission="audit.view" />;
  }

  const logs = await getAdminAuditLogs({ limit: 300 });

  return <AuditTrailViewer logs={logs} />;
}
