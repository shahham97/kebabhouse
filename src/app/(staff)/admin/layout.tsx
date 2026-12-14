import { redirect } from 'next/navigation';
import { getStaffActor } from '@/lib/auth';
import { ADMIN_MODULES } from '@/config/modules';
import { getStoreFeatureConfigForAdmin } from '@/modules/admin/queries';
import { AdminShell } from '@/components/admin/AdminShell';
import { StaffOrderNotifier } from '@/components/staff/StaffOrderNotifier';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getStaffActor();
  if (!actor) {
    redirect('/admin/login');
  }
  if (!actor.isSuperAdmin && !actor.permissions.has('dashboard.view')) {
    redirect('/staff/login');
  }

  const featureConfig = await getStoreFeatureConfigForAdmin(actor.storeId);

  const allowedModules = ADMIN_MODULES.filter((m) => {
    if (!featureConfig.inventoryTrackingEnabled && m.key === 'inventory') {
      return false;
    }
    return actor.isSuperAdmin || actor.permissions.has(m.permission);
  });

  return (
    <AdminShell
      modules={[...allowedModules]}
      staffName={actor.name}
      roleName={actor.roleName}
      isSuperAdmin={actor.isSuperAdmin}
    >
      <StaffOrderNotifier
        storeId={actor.storeId}
        roleName={actor.roleName}
        ordersHref="/admin/orders"
        staffId={actor.id}
        canHandleReadyOrders={
          actor.isSuperAdmin ||
          actor.permissions.has('orders.serve') ||
          actor.permissions.has('orders.dispatch') ||
          actor.permissions.has('till.use') ||
          actor.permissions.has('orders.view')
        }
        screenType="admin"
      />
      {children}
    </AdminShell>
  );
}
