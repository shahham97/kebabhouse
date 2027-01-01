'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { ArrowRight, Tag } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import type { PublicDealWithPlan, PublicProduct } from '@/modules/storefront/queries';
import { RevealOnScroll } from './MotionPrimitives';

const DealBuilderModal = dynamic(
  () => import('./DealBuilderModal').then((m) => m.DealBuilderModal),
  { ssr: false }
);

const ProductCustomizerModal = dynamic(
  () => import('./ProductCustomizerModal').then((m) => m.ProductCustomizerModal),
  { ssr: false }
);

/**
 * Interactive Combo Deals Grid for `/deals`.
 * Clicking "Build Your Order" launches the guided step-by-step popup directly — never redirects to /menu.
 */
export function DealsPageGrid({
  deals,
  initialDealSlug,
}: {
  deals: PublicDealWithPlan[];
  initialDealSlug?: string;
}) {
  const [activeDeal, setActiveDeal] = useState<PublicDealWithPlan | null>(null);

  useEffect(() => {
    if (!initialDealSlug) return;
    const target = deals.find((d) => d.slug === initialDealSlug || d.id === initialDealSlug);
    if (target) setActiveDeal(target);
  }, [initialDealSlug, deals]);

  if (deals.length === 0) {
    return (
      <div className="rounded-2xl border border-border-warm bg-white p-10 text-center text-smoke">
        No combo deals active right now — check back soon or browse our full menu!
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {deals.map((deal) => (
          <div
            key={deal.id}
            data-testid={`deal-card-${deal.slug}`}
            className="flex flex-col overflow-hidden rounded-3xl border border-border-warm bg-white shadow-sm transition hover:shadow-lg"
          >
            <div className="relative h-52 w-full bg-char">
              <Image
                src={deal.imageUrl || '/images/grill-plate.jpg'}
                alt={deal.name}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-char/85 via-transparent to-transparent" />
              <span className="absolute left-4 top-4 rounded-full bg-saffron px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-char">
                {deal.badgeText}
              </span>
              <span className="absolute bottom-4 right-4 rounded-xl bg-char/90 px-3.5 py-1.5 font-mono text-xl font-extrabold text-saffron tabular-nums">
                {formatAUD(deal.priceCents)}
              </span>
            </div>
            <div className="flex flex-1 flex-col p-6">
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char">
                {deal.name}
              </h3>
              <p className="mt-1.5 text-sm text-smoke flex-1">{deal.description}</p>

              {deal.itemsSummary.length > 0 ? (
                <ul className="mt-4 space-y-1 border-t border-border-warm pt-3 text-xs text-char/80">
                  {deal.itemsSummary.map((item) => (
                    <li key={item.id}>
                      • {item.quantity}× {item.productName} ({item.variantName})
                    </li>
                  ))}
                </ul>
              ) : (
                deal.plan.interactiveSteps.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border-warm pt-3">
                    {deal.plan.interactiveSteps.map((step) => (
                      <span
                        key={step.id}
                        className="rounded-full bg-cream-deep px-2.5 py-0.5 text-[11px] font-bold text-char/80"
                      >
                        {step.title}
                      </span>
                    ))}
                  </div>
                )
              )}

              <button
                type="button"
                data-testid={`build-deal-btn-${deal.slug}`}
                onClick={() => setActiveDeal(deal)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ember py-3 text-sm font-bold text-cream hover:bg-ember-dark transition cursor-pointer"
              >
                Build Your Order <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <DealBuilderModal plan={activeDeal?.plan ?? null} onClose={() => setActiveDeal(null)} />
    </>
  );
}

/**
 * Interactive deal pills for the `/menu` Top Deals Bar.
 * Opens DealBuilderModal right on `/menu` (eliminates the /menu ↔ /deals redirect loop).
 */
export function MenuTopDealsPills({ deals }: { deals: PublicDealWithPlan[] }) {
  const [activeDeal, setActiveDeal] = useState<PublicDealWithPlan | null>(null);

  if (deals.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {deals.slice(0, 4).map((deal) => (
          <button
            key={deal.id}
            type="button"
            onClick={() => setActiveDeal(deal)}
            className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 border border-cream/15 px-3 py-1 text-xs font-bold text-cream hover:border-saffron hover:text-saffron transition cursor-pointer"
          >
            <Tag className="h-3 w-3 text-saffron" />
            <span>{deal.name}</span>
            <span className="font-mono text-saffron">{formatAUD(deal.priceCents)}</span>
          </button>
        ))}
      </div>

      <DealBuilderModal plan={activeDeal?.plan ?? null} onClose={() => setActiveDeal(null)} />
    </>
  );
}

/**
 * Interactive Active Combos & Deals Carousel for the Homepage `/`.
 * Opens DealBuilderModal directly on `/`.
 */
export function HomeDealsCarousel({ deals }: { deals: PublicDealWithPlan[] }) {
  const [activeDeal, setActiveDeal] = useState<PublicDealWithPlan | null>(null);

  if (deals.length === 0) return null;

  return (
    <>
      <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory md:grid md:grid-cols-3 md:overflow-visible">
        {deals.map((deal, idx) => (
          <RevealOnScroll key={deal.id} delayMs={idx * 90} className="min-w-[280px] snap-start flex">
            <div className="card-lift flex w-full flex-col overflow-hidden rounded-2xl border border-border-warm bg-white shadow-sm">
              <div className="relative h-40 w-full bg-char overflow-hidden group">
                <Image
                  src={deal.imageUrl || '/images/hsp-box.jpg'}
                  alt={deal.name}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 768px) 80vw, 33vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-char/80 via-transparent to-transparent" />
                <span className="deal-shimmer absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-char shadow">
                  {deal.badgeText}
                </span>
                <span className="absolute bottom-3 right-3 rounded-xl bg-char/90 px-3 py-1 font-mono text-lg font-extrabold text-saffron tabular-nums">
                  {formatAUD(deal.priceCents)}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-char">
                  {deal.name}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-smoke flex-1">{deal.description}</p>
                <button
                  type="button"
                  onClick={() => setActiveDeal(deal)}
                  className="btn-glow mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-char py-2.5 text-sm font-bold text-cream hover:bg-ember cursor-pointer"
                >
                  Order This Deal <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </RevealOnScroll>
        ))}
      </div>

      <DealBuilderModal plan={activeDeal?.plan ?? null} onClose={() => setActiveDeal(null)} />
    </>
  );
}

/**
 * Interactive Ready-To-Order Group Banquets grid for `/catering`.
 * Opens ProductCustomizerModal in-place with strict guest & modifier limits instead of looping to /menu.
 */
export function CateringBanquetsGrid({ products }: { products: PublicProduct[] }) {
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);

  if (products.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const firstVar = p.variants[0];
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-xl font-extrabold uppercase text-char">
                    {p.name}
                  </h3>
                  {firstVar && (
                    <span className="font-mono text-sm font-extrabold text-ember shrink-0">
                      {formatAUD(firstVar.priceCents)}
                      {p.pricingMode === 'PER_PERSON' ? ' per person' : ''}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-smoke leading-relaxed">{p.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(p)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-cream-deep py-2.5 text-xs font-bold text-char hover:bg-ember hover:text-cream transition cursor-pointer"
              >
                Customise &amp; Order <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <ProductCustomizerModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </>
  );
}

/**
 * Single button trigger to open ProductCustomizerModal in-place from SEO category pages.
 */
export function CategoryProductOrderButton({ product }: { product: PublicProduct }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-char py-2.5 text-xs font-bold uppercase tracking-wider text-saffron hover:bg-ember hover:text-cream transition cursor-pointer"
      >
        Customise &amp; Order <ArrowRight className="h-3.5 w-3.5" />
      </button>
      {open && (
        <ProductCustomizerModal product={product} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
