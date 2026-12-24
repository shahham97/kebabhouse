import React from 'react';
import Link from 'next/link';
import { Star, CheckCircle2, MessageSquareQuote, ArrowRight } from 'lucide-react';
import { getApprovedReviews } from '@/modules/storefront/queries';
import { buildBreadcrumbJsonLd, buildReviewsPageJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Verified Customer Reviews & Ratings',
  description:
    'Read verified customer reviews and ratings for Star Kebab House Gungahlin — 100% Halal kebabs, loaded HSPs, Turkish pide, and catering in Canberra ACT.',
  alternates: { canonical: '/reviews' },
  openGraph: {
    title: 'Verified Customer Reviews — Star Kebab House Gungahlin',
    description:
      'Real reviews from verified Star Kebab House orders in Gungahlin, Canberra ACT.',
    url: '/reviews',
  },
};

export default async function ReviewsPage() {
  const reviews = await getApprovedReviews();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Customer Reviews', path: '/reviews' },
  ]);

  const reviewsJsonLd = buildReviewsPageJsonLd(reviews);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '5.0';

  const breakdown = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r) => r.rating === star).length;
    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
    return { star, count, pct };
  });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(reviewsJsonLd) }}
      />

      {/* Hero Header */}
      <section className="rounded-3xl bg-char px-6 py-10 sm:px-10 text-cream relative overflow-hidden">
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
              <MessageSquareQuote className="h-3.5 w-3.5" /> Verified Diners Only
            </span>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-none">
              Customer <span className="text-saffron">Reviews</span>
            </h1>
            <p className="text-sm sm:text-base text-cream/80 max-w-xl">
              Every review on this page comes from a verified Star Kebab House order via a unique
              post-order invitation link.
            </p>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-cream/15 bg-char-soft/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-4xl font-extrabold text-saffron tabular-nums">
                  {avgRating}
                </p>
                <div className="mt-1 flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className="h-4 w-4 fill-saffron text-saffron" />
                  ))}
                </div>
              </div>
              <div className="text-right">
                <p className="font-display text-xl font-bold uppercase text-cream">
                  {reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}
                </p>
                <p className="text-xs text-cream/65">Verified Orders</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-cream/10">
              {breakdown.map((b) => (
                <div key={b.star} className="flex items-center gap-2 text-xs">
                  <span className="w-8 font-mono text-cream/80">{b.star}★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-char">
                    <div
                      className="h-full rounded-full bg-saffron"
                      style={{ width: `${b.pct}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono text-cream/70 tabular-nums">
                    {b.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Reviews Grid */}
      {reviews.length === 0 ? (
        <div className="rounded-3xl border border-border-warm bg-white p-12 text-center space-y-4">
          <p className="font-display text-2xl font-bold uppercase text-char">
            Be One of Our First Featured Reviews
          </p>
          <p className="text-sm text-smoke max-w-md mx-auto">
            Place an order online — shortly after pickup or delivery, we&apos;ll email you a
            private link to share your experience.
          </p>
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
          >
            Order Now <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="flex flex-col justify-between rounded-3xl border border-border-warm bg-white p-6 shadow-xs space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-0.5" aria-label={`${rev.rating} stars`}>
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
                  <span className="inline-flex items-center gap-1 rounded-full bg-herb/10 px-2.5 py-0.5 text-[11px] font-bold text-herb">
                    <CheckCircle2 className="h-3 w-3" /> Verified Order
                  </span>
                </div>

                {rev.title && (
                  <h2 className="font-display text-xl font-bold uppercase tracking-wide text-char">
                    {rev.title}
                  </h2>
                )}
                <p className="text-sm leading-relaxed text-smoke">&ldquo;{rev.comment}&rdquo;</p>
              </div>

              <div className="flex items-center justify-between border-t border-border-warm/80 pt-3 text-xs">
                <span className="font-bold text-char">{rev.customerName}</span>
                <span className="font-mono text-smoke">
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
      )}
    </div>
  );
}
