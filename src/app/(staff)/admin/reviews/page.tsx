import { redirect } from 'next/navigation';
import { Star, Clock, CheckCircle2, Mail } from 'lucide-react';
import { getStaffActor } from '@/lib/auth';
import { db } from '@/lib/db';
import { AccessDenied } from '@/components/admin/AccessDenied';
import { ReviewsModerationClient } from '@/components/admin/ReviewsModerationClient';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  const actor = await getStaffActor();
  if (!actor) redirect('/admin/login');
  if (!actor.isSuperAdmin && !actor.permissions.has('cms.manage')) {
    return <AccessDenied permission="cms.manage" />;
  }

  const [store, reviews, inviteCounts] = await Promise.all([
    db.store.findUnique({ where: { id: actor.storeId }, select: { timezone: true } }),
    db.customerReview.findMany({
      where: { storeId: actor.storeId },
      orderBy: { createdAt: 'desc' },
      take: 250,
    }),
    db.reviewInvite.groupBy({
      by: ['status'],
      where: { storeId: actor.storeId },
      _count: { id: true },
    }),
  ]);

  const approvedCount = reviews.filter((r) => r.status === 'APPROVED').length;
  const pendingCount = reviews.filter((r) => r.status === 'PENDING').length;
  const totalInvites = inviteCounts.reduce((s, r) => s + r._count.id, 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-ember">Growth &amp; Finance</p>
        <h1 className="font-display text-3xl font-bold text-char">Customer Reviews</h1>
        <p className="mt-1 text-sm text-smoke">
          Moderate verified post-order reviews. Approved reviews appear automatically on the
          homepage slider and the dedicated Reviews page.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-smoke">
            <span>Pending Approval</span>
            <Clock className="h-4 w-4 text-saffron" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-char tabular-nums">
            {pendingCount}
          </div>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-smoke">
            <span>Published Reviews</span>
            <CheckCircle2 className="h-4 w-4 text-herb" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-char tabular-nums">
            {approvedCount}
          </div>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-smoke">
            <span>Review Invites Scheduled/Sent</span>
            <Mail className="h-4 w-4 text-ember" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-char tabular-nums">
            {totalInvites}
          </div>
        </div>
      </div>

      <ReviewsModerationClient
        timezone={store?.timezone || 'Australia/Canberra'}
        reviews={reviews.map((r) => ({
          id: r.id,
          orderNumber: r.orderNumber,
          customerName: r.customerName,
          customerEmail: r.customerEmail,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          status: r.status as 'PENDING' | 'APPROVED' | 'REJECTED',
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
