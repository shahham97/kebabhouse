'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Sparkles, Tag, X, CheckCircle2, ArrowRight, Plus, Check } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import type { CheckoutPromoPopupConfig } from '@/lib/store-config';
import type { CheckoutUpsellOfferDto } from '@/modules/storefront/queries';

interface ActiveCouponOption {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  value: number;
  minSpendCents: number;
}

interface CheckoutPromoModalProps {
  config?: CheckoutPromoPopupConfig;
  upsellOffers?: CheckoutUpsellOfferDto[];
  activeCoupons?: ActiveCouponOption[];
  subtotalCents: number;
  onClose: () => void;
  onApplyCouponCode?: (code: string) => void;
  onAddUpsellOffer?: (offer: CheckoutUpsellOfferDto) => void;
}

export function CheckoutPromoModal({
  config,
  upsellOffers = [],
  activeCoupons = [],
  subtotalCents,
  onClose,
  onApplyCouponCode,
  onAddUpsellOffer,
}: CheckoutPromoModalProps) {
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const showConfigBanner = Boolean(config?.enabled);
  const hasAutoDiscount =
    showConfigBanner && config && config.discountType !== 'NONE' && config.discountValue > 0;
  const meetsThreshold = config ? subtotalCents >= config.minSpendCents : false;
  const remainingCents = config ? Math.max(0, config.minSpendCents - subtotalCents) : 0;

  const discountLabel =
    config?.discountType === 'PERCENT'
      ? `${config.discountValue}% OFF`
      : config?.discountType === 'FIXED'
        ? `${formatAUD(config.discountValue)} OFF`
        : '';

  const eligibleCoupons = activeCoupons.slice(0, 2);

  function handleAddOffer(offer: CheckoutUpsellOfferDto) {
    if (!onAddUpsellOffer) return;
    onAddUpsellOffer(offer);
    setAddedIds((prev) => new Set(prev).add(offer.id));
  }

  function handlePrimaryAction() {
    if (config?.couponCode && onApplyCouponCode) {
      onApplyCouponCode(config.couponCode);
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-char/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-promo-title"
    >
      <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-saffron/40 bg-cream shadow-2xl">
        {/* Top Charcoal Header */}
        <div className="relative bg-char px-6 pt-6 pb-5 text-cream shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer popup"
            className="absolute right-4 top-4 rounded-full bg-char-soft p-1.5 text-cream/75 hover:bg-ember hover:text-cream transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-saffron">
            <Sparkles className="h-3.5 w-3.5" />
            {showConfigBanner && config?.badgeText ? config.badgeText : 'MAKE IT A MEAL & SAVE'}
          </span>

          <h2
            id="checkout-promo-title"
            className="mt-3 font-display text-3xl font-extrabold uppercase tracking-wide leading-tight text-cream"
          >
            {showConfigBanner && config?.title ? config.title : 'Complete Your Order'}
          </h2>
          {showConfigBanner && config?.subtitle ? (
            <p className="mt-1.5 text-sm text-cream/80 leading-relaxed">{config.subtitle}</p>
          ) : (
            <p className="mt-1.5 text-sm text-cream/80 leading-relaxed">
              Add a Make-a-Meal upgrade or apply an active house promotion before checking out.
            </p>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {hasAutoDiscount && config && (
            <div
              className={`rounded-2xl border p-4 text-sm ${
                meetsThreshold
                  ? 'border-herb/40 bg-herb/10 text-char'
                  : 'border-saffron/50 bg-saffron/15 text-char'
              }`}
            >
              {meetsThreshold ? (
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-herb mt-0.5" />
                  <div>
                    <p className="font-bold text-herb">{discountLabel} Unlocked Automatically!</p>
                    <p className="text-xs text-smoke mt-0.5">
                      Your order qualifies and the discount is already applied in your Order
                      Summary.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-bold text-char">
                    Add <span className="font-mono text-ember">{formatAUD(remainingCents)}</span>{' '}
                    more to unlock <span className="text-ember">{discountLabel}</span>
                  </p>
                  <p className="text-xs text-smoke">
                    Applies automatically at checkout on orders over{' '}
                    <span className="font-mono font-semibold">
                      {formatAUD(config.minSpendCents)}
                    </span>
                    .
                  </p>
                  <Link
                    href="/menu"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-ember hover:underline"
                  >
                    Add More Items From Menu <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Admin-Configured Make-a-Meal & Upsell Offers */}
          {upsellOffers.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-smoke">
                Make-a-Meal &amp; Add-On Offers
              </p>
              <div className="space-y-2">
                {upsellOffers.slice(0, 3).map((offer) => {
                  const isAdded = addedIds.has(offer.id);
                  return (
                    <div
                      key={offer.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border-warm bg-white p-3 shadow-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-cream-deep">
                          <Image
                            src={offer.offerImageUrl || '/images/sides-chips.jpg'}
                            alt={offer.offerProductName}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-saffron/25 px-2 py-0.5 text-[10px] font-extrabold uppercase text-char">
                              {offer.badgeText}
                            </span>
                          </div>
                          <p className="mt-0.5 text-sm font-bold text-char truncate">
                            {offer.title || offer.offerProductName}
                          </p>
                          <p className="text-xs text-smoke truncate">
                            {offer.offerProductName} ({offer.offerVariantName}) ·{' '}
                            <span className="font-mono font-bold text-ember">
                              {formatAUD(offer.offerPriceCents)}
                            </span>
                            {offer.savingsCents > 0 && (
                              <span className="ml-1 font-mono line-through opacity-60">
                                {formatAUD(offer.regularPriceCents)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleAddOffer(offer)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          isAdded
                            ? 'bg-herb/15 text-herb'
                            : 'bg-char text-saffron hover:bg-ember hover:text-cream'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Added
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" /> Add
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Admin Promo Codes */}
          {(config?.couponCode || eligibleCoupons.length > 0) && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-smoke">
                Active Promo Codes
              </p>
              {config?.couponCode && (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-ember/50 bg-white px-4 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-smoke">
                    <Tag className="h-3.5 w-3.5 text-ember" /> Featured Code:{' '}
                    <strong className="font-mono text-char">{config.couponCode}</strong>
                  </span>
                  {onApplyCouponCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCouponCode(config.couponCode);
                        onClose();
                      }}
                      className="rounded-lg bg-ember px-3 py-1 text-xs font-bold text-cream hover:bg-ember-dark cursor-pointer"
                    >
                      Apply
                    </button>
                  )}
                </div>
              )}
              {eligibleCoupons
                .filter((c) => c.code !== config?.couponCode)
                .map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-dashed border-ember/40 bg-white px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-extrabold text-char">{c.code}</span>
                      <span className="ml-2 font-semibold text-ember">
                        {c.kind === 'PERCENT' ? `${c.value}% OFF` : `${formatAUD(c.value)} OFF`}
                      </span>
                      {c.minSpendCents > 0 && (
                        <span className="ml-1.5 text-smoke">
                          (min. {formatAUD(c.minSpendCents)})
                        </span>
                      )}
                    </div>
                    {onApplyCouponCode && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyCouponCode(c.code);
                          onClose();
                        }}
                        className="rounded-lg bg-char px-3 py-1 text-xs font-bold text-saffron hover:bg-ember hover:text-cream transition cursor-pointer"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="w-full rounded-2xl bg-ember py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/20 hover:bg-ember-dark transition cursor-pointer"
          >
            {showConfigBanner && config?.ctaLabel
              ? config.ctaLabel
              : 'Continue to Checkout'}
          </button>
        </div>
      </div>
    </div>
  );
}
