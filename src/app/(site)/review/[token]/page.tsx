import React from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { validateReviewInviteToken } from '@/modules/reviews/service';
import { ReviewSubmissionForm } from '@/components/storefront/ReviewSubmissionForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Leave a Verified Order Review',
  robots: { index: false, follow: false },
};

export default async function ReviewByTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const status = await validateReviewInviteToken(token);

  if (!status.valid) {
    const copy =
      status.reason === 'used'
        ? {
            icon: CheckCircle2,
            iconClass: 'bg-herb/15 text-herb',
            title: 'Review Already Submitted',
            body: 'Thank you! A review has already been submitted using this single-use link.',
          }
        : status.reason === 'expired'
          ? {
              icon: Clock,
              iconClass: 'bg-saffron/20 text-ember',
              title: 'Review Link Expired',
              body: 'This review invitation has expired. Review links remain active for 7 days after your order.',
            }
          : {
              icon: AlertCircle,
              iconClass: 'bg-chilli/15 text-chilli',
              title: 'Invalid Review Link',
              body: 'We could not verify this review link. Please check the link in your order email.',
            };

    const Icon = copy.icon;

    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${copy.iconClass}`}
        >
          <Icon className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold uppercase text-char">{copy.title}</h1>
        <p className="text-sm text-smoke">{copy.body}</p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href="/reviews"
            className="inline-flex items-center rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
          >
            Read Customer Reviews
          </Link>
          <Link
            href="/menu"
            className="inline-flex items-center rounded-full border border-border-warm px-6 py-3 text-sm font-bold text-char hover:border-ember transition"
          >
            Browse Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10 sm:py-14">
      <ReviewSubmissionForm
        token={token}
        orderNumber={status.orderNumber}
        defaultName={status.customerName}
        storeName={status.storeName}
      />
    </div>
  );
}
