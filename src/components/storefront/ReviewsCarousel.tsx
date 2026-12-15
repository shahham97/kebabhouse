'use client';

import React from 'react';
import Link from 'next/link';
import { Star, Quote, ArrowRight, CheckCircle2 } from 'lucide-react';

export interface PublicApprovedReview {
  id: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  orderNumber: string;
  createdAt: string;
}

export function ReviewsCarousel({ reviews }: { reviews: PublicApprovedReview[] }) {
  if (reviews.length === 0) return null;

  const avgRating = (
    reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
  ).toFixed(1);

  // Duplicate list for seamless continuous marquee scrolling when 2+ reviews exist
  const trackItems = reviews.length >= 2 ? [...reviews, ...reviews] : reviews;
  const durationSec = Math.max(24, reviews.length * 7);

  return (
    <section className="overflow-hidden border-y border-border-warm bg-white/80 py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
              <Star className="h-3.5 w-3.5 fill-saffron text-saffron" /> Verified Customer Reviews
            </p>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
              Loved Across Gungahlin
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 rounded-full border border-border-warm bg-cream px-4 py-2">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className="h-3.5 w-3.5 fill-saffron text-saffron" />
                ))}
              </div>
              <span className="font-mono text-sm font-extrabold text-char">{avgRating}</span>
              <span className="text-xs text-smoke">({reviews.length})</span>
            </div>

            <Link
              href="/reviews"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:text-ember-dark transition"
            >
              All Reviews <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Continuously sliding marquee track (pauses on hover) */}
      <div className="relative">
        <div
          className="reviews-marquee flex gap-5 px-4 sm:px-6"
          style={
            reviews.length >= 2
              ? ({
                  '--reviews-duration': `${durationSec}s`,
                } as React.CSSProperties)
              : undefined
          }
        >
          {trackItems.map((rev, idx) => (
            <article
              key={`${rev.id}-${idx}`}
              className="w-[310px] sm:w-[360px] shrink-0 rounded-3xl border border-border-warm bg-cream/70 p-6 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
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
                  </div>
                  <Quote className="h-5 w-5 text-ember/30" />
                </div>

                {rev.title && (
                  <h3 className="font-display text-xl font-bold uppercase tracking-wide text-char leading-tight">
                    {rev.title}
                  </h3>
                )}

                <p className="text-sm leading-relaxed text-smoke line-clamp-4">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-border-warm/80 pt-3 text-xs">
                <div>
                  <p className="font-bold text-char">{rev.customerName}</p>
                  <p className="inline-flex items-center gap-1 text-[11px] text-herb font-medium">
                    <CheckCircle2 className="h-3 w-3" /> Verified Order
                  </p>
                </div>
                <span className="font-mono text-[11px] text-smoke">
                  {new Date(rev.createdAt).toLocaleDateString('en-AU', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
