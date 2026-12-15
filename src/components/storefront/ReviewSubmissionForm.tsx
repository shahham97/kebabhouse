'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { Star, CheckCircle2, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { submitOrderReviewAction } from '@/modules/reviews/actions';
import { cn } from '@/lib/utils';

interface ReviewSubmissionFormProps {
  token: string;
  orderNumber: string;
  defaultName: string;
  storeName: string;
}

export function ReviewSubmissionForm({
  token,
  orderNumber,
  defaultName,
  storeName,
}: ReviewSubmissionFormProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [customerName, setCustomerName] = useState(defaultName);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await submitOrderReviewAction({
        token,
        rating,
        customerName,
        title,
        comment,
      });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setSubmitted(true);
    });
  }

  if (submitted) {
    return (
      <div className="rounded-3xl border border-herb/35 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-herb/15 text-herb">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
          Thank You For Your Review!
        </h2>
        <p className="text-sm text-smoke max-w-md mx-auto">
          Your review for order <span className="font-mono font-bold text-char">{orderNumber}</span>{' '}
          has been received. Once approved by our team, it will appear on our customer reviews page.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/reviews"
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
          >
            View Customer Reviews <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-full border border-border-warm px-6 py-3 text-sm font-bold text-char hover:border-ember transition"
          >
            Order Again
          </Link>
        </div>
      </div>
    );
  }

  const activeRating = hoverRating || rating;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 shadow-sm space-y-6"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center rounded-full bg-saffron/20 px-3 py-1 font-mono text-xs font-bold text-char">
          Verified Order {orderNumber}
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
          How Was Your {storeName} Order?
        </h1>
        <p className="text-sm text-smoke">
          Share your honest feedback — this private link is single-use and tied to your order.
        </p>
      </div>

      {/* Star Rating Picker */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-smoke">
          Overall Rating *
        </label>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onMouseEnter={() => setHoverRating(star)}
              onMouseLeave={() => setHoverRating(0)}
              onClick={() => setRating(star)}
              aria-label={`Rate ${star} out of 5 stars`}
              className="p-1 transition-transform hover:scale-110 cursor-pointer"
            >
              <Star
                className={cn(
                  'h-8 w-8 transition-colors',
                  star <= activeRating
                    ? 'fill-saffron text-saffron'
                    : 'text-border-warm fill-transparent'
                )}
              />
            </button>
          ))}
          <span className="ml-2 font-mono text-sm font-bold text-char">{activeRating} / 5</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="review-name"
            className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
          >
            Display Name *
          </label>
          <input
            id="review-name"
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Your first name or initials"
            className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="review-title"
            className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
          >
            Headline (Optional)
          </label>
          <input
            id="review-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Best HSP in Gungahlin!"
            className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="review-comment"
          className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
        >
          Your Review *
        </label>
        <textarea
          id="review-comment"
          rows={4}
          required
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us about the food, flavour, service, or delivery speed..."
          className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:border-ember focus:outline-none"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-chilli/30 bg-chilli/10 px-4 py-3 text-sm font-medium text-chilli"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-ember py-3.5 font-display text-xl font-extrabold uppercase tracking-wide text-cream shadow-lg hover:bg-ember-dark disabled:opacity-60 transition cursor-pointer"
      >
        {isPending ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Submitting Review…
          </>
        ) : (
          'Submit Verified Review'
        )}
      </button>
    </form>
  );
}
