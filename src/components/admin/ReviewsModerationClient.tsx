'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Star, CheckCircle2, XCircle, Clock, Loader2 } from 'lucide-react';
import { moderateReviewAction } from '@/modules/reviews/actions';
import { formatStoreDateTime } from '@/lib/time';

export interface AdminReviewRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  rating: number;
  title: string;
  comment: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export function ReviewsModerationClient({
  reviews,
  timezone,
}: {
  reviews: AdminReviewRow[];
  timezone: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtered =
    filter === 'ALL' ? reviews : reviews.filter((r) => r.status === filter);

  function handleModerate(reviewId: string, status: 'APPROVED' | 'REJECTED' | 'PENDING') {
    setBusyId(reviewId);
    setFeedback(null);
    startTransition(async () => {
      const res = await moderateReviewAction({ reviewId, status });
      setBusyId(null);
      if (res.ok) {
        setFeedback(`Review for ${res.data.orderNumber} marked as ${res.data.status}.`);
        router.refresh();
      } else {
        setFeedback(res.error.message);
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => {
            const count =
              tab === 'ALL' ? reviews.length : reviews.filter((r) => r.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  filter === tab
                    ? 'bg-char text-saffron'
                    : 'border border-border-warm bg-white text-smoke hover:text-char'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>
        {feedback && <p className="text-xs font-semibold text-herb">{feedback}</p>}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border-warm bg-white p-10 text-center text-sm text-smoke">
          No reviews in this status yet. Reviews are automatically invited 20 minutes after an order
          is delivered or picked up.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rev) => {
            const isBusy = busyId === rev.id;
            return (
              <div
                key={rev.id}
                className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-ember">
                        {rev.orderNumber}
                      </span>
                      <span className="font-semibold text-sm text-char">{rev.customerName}</span>
                      <span className="text-xs text-smoke">({rev.customerEmail})</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          rev.status === 'APPROVED'
                            ? 'bg-herb/15 text-herb'
                            : rev.status === 'REJECTED'
                              ? 'bg-chilli/15 text-chilli'
                              : 'bg-saffron/25 text-char'
                        }`}
                      >
                        {rev.status === 'APPROVED' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : rev.status === 'REJECTED' ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {rev.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= rev.rating
                              ? 'fill-saffron text-saffron'
                              : 'text-border-warm fill-transparent'
                          }`}
                        />
                      ))}
                      <span className="ml-2 text-xs text-smoke">
                        {formatStoreDateTime(rev.createdAt, timezone)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {rev.status !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleModerate(rev.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 rounded-xl bg-herb px-3 py-1.5 text-xs font-bold text-cream hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve &amp; Publish
                      </button>
                    )}
                    {rev.status !== 'REJECTED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleModerate(rev.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 rounded-xl border border-chilli/35 bg-chilli/10 px-3 py-1.5 text-xs font-bold text-chilli hover:bg-chilli hover:text-cream disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}
                  </div>
                </div>

                {rev.title && (
                  <p className="font-semibold text-sm text-char">{rev.title}</p>
                )}
                <p className="text-sm text-smoke leading-relaxed">{rev.comment}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
