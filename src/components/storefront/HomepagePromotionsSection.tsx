'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { BadgePercent, Clock, Flame, ShoppingBag, Tag } from 'lucide-react';
import {
  formatCountdownDuration,
  resolvePromotionStatus,
} from '@/lib/homepage-promotions';
import { formatAUD } from '@/lib/money';
import { formatStoreDateTime } from '@/lib/time';
import type { PublicHomepagePromotion } from '@/modules/storefront/queries';
import { useCart } from './CartProvider';
import { PromoKebabMascot } from './PromoKebabMascot';

interface HomepagePromotionsSectionProps {
  promotions: PublicHomepagePromotion[];
  storeTimezone: string;
  serverNowIso: string;
}

export function HomepagePromotionsSection({
  promotions,
  storeTimezone,
  serverNowIso,
}: HomepagePromotionsSectionProps) {
  const { addItem } = useCart();
  const [nowMs, setNowMs] = useState<number>(() => new Date(serverNowIso).getTime());

  useEffect(() => {
    setNowMs(Date.now());
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (!promotions || promotions.length === 0) return null;

  const nowDate = new Date(nowMs);
  const visible = promotions
    .map((promo) => ({
      promo,
      status: resolvePromotionStatus(promo, nowDate),
    }))
    .filter((entry) => entry.status === 'COMING_SOON' || entry.status === 'LIVE');

  if (visible.length === 0) return null;

  function handleAddPromoToCart(
    promo: PublicHomepagePromotion,
    e: React.MouseEvent<HTMLButtonElement>
  ) {
    const rect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    addItem(
      {
        variantId: promo.variantId,
        productId: promo.productId,
        categoryId: promo.categoryId,
        productName: promo.title || promo.productName,
        variantName: `${promo.variantName} (${promo.badgeText})`,
        imageUrl: promo.imageUrl,
        basePriceCents: promo.promoPriceCents,
        modifiers: promo.defaultModifiers,
        quantity: promo.quantity,
        notes: `Promo: ${promo.title}`,
        availableVariants: promo.availableVariants,
      },
      { origin }
    );
  }

  return (
    <section
      data-testid="homepage-promotions-section"
      aria-label="Limited-time promotions"
      className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 pb-2"
    >
      <div className="mb-2 sm:mb-0 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
            <BadgePercent className="h-3.5 w-3.5" /> Limited-Time Drop
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
            Special Promotions
          </h2>
        </div>
      </div>

      <div
        className={
          visible.length === 1
            ? 'grid grid-cols-1 gap-5'
            : 'grid grid-cols-1 gap-5 md:grid-cols-2'
        }
      >
        {visible.map(({ promo, status }) => {
          const isComingSoon = status === 'COMING_SOON';
          const isLive = status === 'LIVE';
          const savingsCents = Math.max(0, promo.regularPriceCents - promo.promoPriceCents);

          const countdownTargetMs = isComingSoon
            ? promo.startsAt
              ? new Date(promo.startsAt).getTime()
              : null
            : promo.endsAt
              ? new Date(promo.endsAt).getTime()
              : null;

          const remainingMs =
            countdownTargetMs !== null ? Math.max(0, countdownTargetMs - nowMs) : null;

          return (
            <div key={promo.id} className="relative pt-[104px] sm:pt-[96px]">
              <div className="relative">
                <PromoKebabMascot savingsCents={savingsCents} />
                <div
                  data-testid={`homepage-promo-card-${promo.id}`}
                  className="group relative overflow-hidden rounded-3xl border-2 border-saffron/60 bg-char text-cream shadow-xl"
                >
              <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
                {/* Photo */}
                <div className="relative aspect-[16/10] sm:aspect-auto sm:col-span-5 min-h-[200px] overflow-hidden bg-char-soft">
                  <Image
                    src={promo.imageUrl || '/images/hero-grill.jpg'}
                    alt={promo.title}
                    fill
                    unoptimized={(promo.imageUrl || '').startsWith('/api/uploads/')}
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="(max-width: 640px) 100vw, 42vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-char/75 via-transparent to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-char/60" />

                  {/* Promotion Stamp */}
                  <span
                    className={`absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-lg ${
                      isComingSoon
                        ? 'bg-saffron text-char'
                        : 'deal-shimmer text-char'
                    }`}
                  >
                    {isComingSoon ? (
                      <>
                        <Clock className="h-3.5 w-3.5" /> Coming Soon
                      </>
                    ) : (
                      <>
                        <Flame className="h-3.5 w-3.5 text-ember" /> {promo.badgeText}
                      </>
                    )}
                  </span>

                  {savingsCents > 0 && (
                    <span className="absolute bottom-3 left-3.5 rounded-lg bg-ember px-2.5 py-1 font-mono text-xs font-extrabold uppercase text-cream shadow">
                      Save {formatAUD(savingsCents)}
                    </span>
                  )}
                </div>

                {/* Details + Countdown + CTA */}
                <div className="sm:col-span-7 flex flex-col justify-between p-5 sm:p-7 space-y-4">
                  <div className="space-y-2.5 sm:pr-20">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-saffron/40 bg-saffron/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-saffron">
                        <Tag className="h-3 w-3" />
                        {promo.productName} ({promo.variantName})
                        {promo.quantity > 1 ? ` × ${promo.quantity}` : ''}
                      </span>

                      {remainingMs !== null && (
                        <span
                          data-testid="promo-countdown"
                          className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 border border-cream/20 px-3 py-1 font-mono text-xs font-bold text-cream tabular-nums"
                        >
                          <Clock className="h-3.5 w-3.5 text-saffron" />
                          {isComingSoon ? 'Starts in ' : 'Ends in '}
                          <span className="text-saffron">
                            {formatCountdownDuration(remainingMs)}
                          </span>
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide leading-tight text-cream">
                      {promo.title}
                    </h3>

                    {promo.subtitle && (
                      <p className="text-xs sm:text-sm text-cream/80 leading-relaxed">
                        {promo.subtitle}
                      </p>
                    )}

                    {isComingSoon && promo.startsAt && (
                      <p className="text-xs font-semibold text-saffron/90">
                        Available from {formatStoreDateTime(promo.startsAt, storeTimezone)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-cream/15 pt-4">
                    <div className="flex items-baseline gap-2.5">
                      <span
                        data-testid="promo-price-display"
                        className="font-mono text-3xl font-extrabold text-saffron tabular-nums"
                      >
                        {formatAUD(promo.promoPriceCents)}
                      </span>
                      {promo.regularPriceCents > promo.promoPriceCents && (
                        <span className="font-mono text-sm text-cream/55 line-through tabular-nums">
                          {formatAUD(promo.regularPriceCents)}
                        </span>
                      )}
                    </div>

                    {isLive ? (
                      <button
                        type="button"
                        data-testid="promo-add-to-cart-btn"
                        onClick={(e) => handleAddPromoToCart(promo, e)}
                        className="btn-glow inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/30 hover:bg-ember-dark cursor-pointer"
                      >
                        <ShoppingBag className="h-4 w-4" />
                        Add to Cart
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="promo-coming-soon-btn"
                        disabled
                        className="inline-flex items-center gap-2 rounded-full border border-saffron/50 bg-saffron/15 px-6 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-saffron opacity-90 cursor-not-allowed"
                      >
                        <Clock className="h-4 w-4" />
                        Coming Soon
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
          );
        })}
      </div>
    </section>
  );
}
