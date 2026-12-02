'use client';

import React from 'react';
import Link from 'next/link';
import { Sparkles, Tag, X, CheckCircle2, ArrowRight } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import type { CheckoutPromoPopupConfig } from '@/lib/store-config';

interface CheckoutPromoModalProps {
  config: CheckoutPromoPopupConfig;
  subtotalCents: number;
  onClose: () => void;
  onApplyCouponCode?: (code: string) => void;
}

export function CheckoutPromoModal({
  config,
  subtotalCents,
  onClose,
  onApplyCouponCode,
}: CheckoutPromoModalProps) {
  const hasAutoDiscount = config.discountType !== 'NONE' && config.discountValue > 0;
  const meetsThreshold = subtotalCents >= config.minSpendCents;
  const remainingCents = Math.max(0, config.minSpendCents - subtotalCents);

  const discountLabel =
    config.discountType === 'PERCENT'
      ? `${config.discountValue}% OFF`
      : config.discountType === 'FIXED'
        ? `${formatAUD(config.discountValue)} OFF`
        : '';

  function handlePrimaryAction() {
    if (config.couponCode && onApplyCouponCode) {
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
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-saffron/40 bg-cream shadow-2xl">
        {/* Top Charcoal Header */}
        <div className="relative bg-char px-6 pt-6 pb-5 text-cream">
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
            {config.badgeText}
          </span>

          <h2
            id="checkout-promo-title"
            className="mt-3 font-display text-3xl font-extrabold uppercase tracking-wide leading-tight text-cream"
          >
            {config.title}
          </h2>
          {config.subtitle && (
            <p className="mt-1.5 text-sm text-cream/80 leading-relaxed">{config.subtitle}</p>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {hasAutoDiscount && (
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
                    <p className="font-bold text-herb">
                      {discountLabel} Unlocked Automatically!
                    </p>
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

          {config.couponCode && (
            <div className="flex items-center justify-between rounded-xl border border-dashed border-ember/50 bg-white px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-smoke">
                <Tag className="h-3.5 w-3.5 text-ember" /> Promo Code
              </span>
              <span className="font-mono text-sm font-extrabold tracking-widest text-char">
                {config.couponCode}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="w-full rounded-2xl bg-ember py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/20 hover:bg-ember-dark transition cursor-pointer"
          >
            {config.ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
