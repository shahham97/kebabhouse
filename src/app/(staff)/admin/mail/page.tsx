import React from 'react';
import { guardAdminPage } from '@/modules/admin/queries';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { getAdminMailData } from '@/modules/mail/queries';
import { MailCenterClient } from '@/components/admin/mail/MailCenterClient';

export const dynamic = 'force-dynamic';

export default async function AdminMailPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; thread?: string }>;
}) {
  const guard = await guardAdminPage('mail.manage');
  if (!guard.ok) {
    return <AccessDenied permission="mail.manage" message={guard.forbiddenMessage} />;
  }

  const [data, sp] = await Promise.all([
    getAdminMailData(guard.actor.storeId),
    searchParams,
  ]);

  return (
    <MailCenterClient
      data={data}
      initialTab={sp.tab}
      initialThreadId={sp.thread}
    />
  );
}
