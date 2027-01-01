'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BrandLogoAnimated } from '@/components/BrandLogoAnimated';
import { usePathname } from 'next/navigation';
import {
  Flame,
  ShoppingBag,
  Award,
  MapPin,
  Menu,
  X,
  Truck,
  Store,
  PackageSearch,
  Tag,
  BadgePercent,
  Star,
  Gift,
  UtensilsCrossed,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAUD } from '@/lib/money';
import { evaluateFreeDelivery, type FreeDeliveryConfig } from '@/lib/free-delivery';
import { evaluateSpendRewardProgress } from '@/lib/spend-reward';
import type { PublicSpendReward } from '@/modules/storefront/queries';
import { useCart } from './CartProvider';

interface NavLinkItem {
  id: string;
  label: string;
  href: string;
}

interface AnnouncementItem {
  id: string;
  text: string;
  linkHref: string | null;
}

interface StoreHeaderProps {
  storeName: string;
  announcements: AnnouncementItem[];
  navItems: NavLinkItem[];
  freeDeliveryConfig?: FreeDeliveryConfig;
  spendReward?: PublicSpendReward | null;
}

const SECONDARY_NAV_ITEMS = [
  { label: 'Deals', href: '/deals', icon: Tag },
  { label: 'Promotions', href: '/deals#promotions', icon: BadgePercent },
  { label: 'Welcome Offers', href: '/deals#welcome-offers', icon: Gift },
  { label: 'Star of the Week', href: '/deals#star-of-the-week', icon: Star },
  { label: 'Catering', href: '/catering', icon: UtensilsCrossed },
];

function normalizeNavHref(href: string): string {
  const trimmed = href.trim().toLowerCase();
  if (trimmed === '/' || trimmed === '') return '/';
  return trimmed.replace(/\/+$/, '');
}

function normalizeNavLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function StoreHeader({
  storeName,
  announcements,
  navItems,
  freeDeliveryConfig,
  spendReward = null,
}: StoreHeaderProps) {
  const pathname = usePathname();
  const {
    itemCount,
    subtotalCents,
    qualifyingSubtotalCents,
    hasSpendRewardInCart,
    claimSpendReward,
    fulfilment,
    postcode,
    timing,
    appliedPromo,
    setAppliedPromo,
    openDrawer,
    openFulfilmentModal,
    hydrated,
  } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryAnnouncement = announcements[0] ?? null;

  // Keep main navigation clean: exclude Promo Codes and Contact & Hours (Contact & Hours lives in the footer),
  // and deduplicate by both href and label so no item (e.g. Catering) can ever be duplicated.
  const rawNav: NavLinkItem[] =
    navItems.length > 0
      ? navItems
      : [
          { id: 'menu', label: 'Menu', href: '/menu' },
          { id: 'deals', label: 'Deals', href: '/deals' },
          { id: 'catering', label: 'Catering', href: '/catering' },
          { id: 'reviews', label: 'Reviews', href: '/reviews' },
          { id: 'about', label: 'About', href: '/about' },
        ];

  const fallbackNav: NavLinkItem[] = [];
  const seenHrefs = new Set<string>();
  const seenLabels = new Set<string>();

  for (const item of rawNav) {
    const normHref = normalizeNavHref(item.href);
    const normLabel = normalizeNavLabel(item.label);
    if (
      normHref.includes('promo-code') ||
      normLabel.includes('promo code') ||
      normHref === '/contact' ||
      normLabel.includes('contact')
    ) {
      continue;
    }
    if (seenHrefs.has(normHref) || seenLabels.has(normLabel)) {
      continue;
    }
    seenHrefs.add(normHref);
    seenLabels.add(normLabel);
    fallbackNav.push(item);
  }

  // Ensure Catering & Reviews are reachable from primary nav if CMS hasn't added them yet
  if (!seenHrefs.has('/catering') && !seenLabels.has('catering')) {
    const dealsIdx = fallbackNav.findIndex((i) => normalizeNavHref(i.href) === '/deals');
    fallbackNav.splice(dealsIdx >= 0 ? dealsIdx + 1 : fallbackNav.length, 0, {
      id: 'catering',
      label: 'Catering',
      href: '/catering',
    });
    seenHrefs.add('/catering');
    seenLabels.add('catering');
  }
  if (!seenHrefs.has('/reviews') && !seenLabels.has('reviews')) {
    const aboutIdx = fallbackNav.findIndex((i) => normalizeNavHref(i.href) === '/about');
    fallbackNav.splice(aboutIdx >= 0 ? aboutIdx : fallbackNav.length, 0, {
      id: 'reviews',
      label: 'Reviews',
      href: '/reviews',
    });
    seenHrefs.add('/reviews');
    seenLabels.add('reviews');
  }

  const fulfilmentLabel =
    fulfilment === 'DELIVERY'
      ? postcode
        ? `Delivery ${postcode}`
        : 'Delivery'
      : 'Pickup';

  const freeDeliveryEval =
    hydrated && itemCount > 0 && freeDeliveryConfig
      ? evaluateFreeDelivery(freeDeliveryConfig, subtotalCents)
      : null;

  const spendRewardEval =
    spendReward && spendReward.enabled
      ? evaluateSpendRewardProgress(spendReward, hydrated ? qualifyingSubtotalCents : 0)
      : null;

  return (
    <header className="sticky top-0 z-40 w-full">
      {/* Contextual Promo Code Sliding Ticker (slides Left -> Right ONLY when a promo code is active) */}
      {hydrated && appliedPromo && (
        <div
          role="status"
          aria-live="polite"
          className="relative overflow-hidden bg-herb text-cream border-b border-cream/20"
        >
          <div className="flex items-center py-1.5 pr-9">
            <div className="promo-ticker-ltr items-center gap-3 text-xs font-bold tracking-wide">
              <Tag className="h-3.5 w-3.5 shrink-0 text-saffron" />
              <span>
                Promo code <strong className="font-mono text-saffron">{appliedPromo.code}</strong>{' '}
                applied — <strong>{appliedPromo.label}</strong> is now active on your order!
              </span>
              <span className="opacity-50">•</span>
              <span>Discount reflected automatically at checkout</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAppliedPromo(null)}
            aria-label="Dismiss promo notification"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-herb/90 p-1 text-cream/85 hover:text-saffron transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Prominent Spend-Threshold Free Item Banner (shown ONLY when enabled & LIVE) */}
      {spendReward && spendRewardEval?.active && (
        <div
          data-testid="spend-reward-banner"
          role="status"
          aria-live="polite"
          className={cn(
            'border-b transition-colors duration-300',
            spendRewardEval.qualified
              ? 'border-herb/40 bg-herb text-cream'
              : 'border-saffron/40 bg-gradient-to-r from-ember via-ember-dark to-char text-cream'
          )}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2">
            <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
              <Gift className="h-4 w-4 shrink-0 text-saffron" />
              <span className="hidden sm:inline rounded-full bg-saffron px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-char shrink-0">
                {spendReward.badgeText}
              </span>
              <span className="font-bold leading-snug">
                {spendRewardEval.qualified
                  ? hasSpendRewardInCart
                    ? `Free ${spendReward.rewardProductName} added to your basket!`
                    : `Unlocked! Claim your FREE ${spendReward.rewardProductName}!`
                  : `${spendReward.title}${
                      hydrated && itemCount > 0
                        ? ` — Add ${formatAUD(spendRewardEval.remainingCents)} more!`
                        : ''
                    }`}
              </span>
            </div>

            {spendRewardEval.qualified ? (
              hasSpendRewardInCart ? (
                <span className="shrink-0 rounded-full bg-cream/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-cream">
                  ✓ FREE In Basket
                </span>
              ) : (
                <button
                  type="button"
                  onClick={claimSpendReward}
                  className="shrink-0 rounded-full bg-saffron px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-char shadow hover:bg-cream transition cursor-pointer"
                >
                  Claim Free Item
                </button>
              )
            ) : (
              <Link
                href="/menu"
                className="shrink-0 rounded-full border border-saffron/60 bg-char/60 px-2.5 py-0.5 text-[11px] font-bold text-saffron hover:bg-saffron hover:text-char transition"
              >
                Shop Now
              </Link>
            )}
          </div>
          {hydrated && itemCount > 0 && !spendRewardEval.qualified && (
            <div className="h-1 w-full bg-char/40">
              <div
                className="h-full bg-saffron transition-all duration-500 ease-out"
                style={{ width: `${spendRewardEval.progressPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Warm Char / Saffron Announcement Bar */}
      {primaryAnnouncement && !appliedPromo && !(spendReward && spendRewardEval?.active) && (
        <div className="bg-char text-cream border-b border-saffron/25">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-1.5 text-center text-xs sm:text-sm font-medium">
            <Flame className="h-3.5 w-3.5 shrink-0 text-saffron" />
            {primaryAnnouncement.linkHref ? (
              <Link
                href={primaryAnnouncement.linkHref}
                className="hover:text-saffron transition underline-offset-4 hover:underline"
              >
                {primaryAnnouncement.text}
              </Link>
            ) : (
              <span>{primaryAnnouncement.text}</span>
            )}
          </div>
        </div>
      )}

      {/* Main Nav Bar */}
      <div className="border-b border-border-warm bg-cream/98 shadow-xs">
        <div className="mx-auto flex h-16 sm:h-18 max-w-7xl flex-nowrap items-center justify-between gap-2 xl:gap-3 px-4 sm:px-6">
          {/* Brand Logo */}
          <Link
            href="/"
            className="flex items-center group shrink-0 transition-transform duration-300 hover:scale-105"
            aria-label={storeName}
          >
            <BrandLogoAnimated
              src="/images/logo-transparent.png"
              alt={`${storeName} logo`}
              width={96}
              height={63}
              sizes="96px"
              priority
              imgClassName="h-12 sm:h-14 w-auto drop-shadow-sm"
            />
          </Link>

          {/* Desktop CMS Nav Links */}
          <nav className="hidden lg:flex flex-nowrap items-center gap-0.5 xl:gap-1 shrink-0" aria-label="Primary">
            {fallbackNav.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    'whitespace-nowrap shrink-0 rounded-full px-2.5 xl:px-3.5 py-1.5 text-sm font-semibold transition',
                    active
                      ? 'bg-char text-saffron'
                      : 'text-char hover:bg-cream-deep hover:text-ember'
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex flex-nowrap items-center gap-1.5 xl:gap-2.5 shrink-0">
            {/* Interactive Fulfilment Chip */}
            <button
              type="button"
              onClick={openFulfilmentModal}
              className="hidden md:inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-border-warm bg-white px-2.5 xl:px-3 py-1.5 text-xs font-semibold text-char shadow-xs hover:border-ember transition cursor-pointer"
            >
              {fulfilment === 'DELIVERY' ? (
                <Truck className="h-3.5 w-3.5 shrink-0 text-ember" />
              ) : (
                <Store className="h-3.5 w-3.5 shrink-0 text-ember" />
              )}
              <span className="whitespace-nowrap">{fulfilmentLabel}</span>
              <span className="whitespace-nowrap text-smoke">· {timing === 'ASAP' ? 'ASAP' : 'Scheduled'}</span>
              <span className="ml-0.5 whitespace-nowrap text-ember font-bold">Change</span>
            </button>

            {/* Track Order Link */}
            <Link
              href="/track"
              className="hidden sm:inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-border-warm bg-white px-2.5 xl:px-3 py-1.5 text-xs font-semibold text-char hover:border-ember hover:text-ember transition"
            >
              <PackageSearch className="h-3.5 w-3.5 shrink-0 text-ember" />
              <span className="whitespace-nowrap">Track Order</span>
            </Link>

            {/* Star Rewards Subscription Link (no customer login/accounts) */}
            <Link
              href="/star-rewards"
              className="hidden sm:inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-saffron/45 bg-saffron/15 px-2.5 xl:px-3 py-1.5 text-xs font-semibold text-char hover:bg-saffron/30 transition"
            >
              <Award className="h-3.5 w-3.5 shrink-0 text-ember" />
              <span className="whitespace-nowrap">Star Rewards</span>
            </Link>

            {/* Basket Button */}
            <button
              type="button"
              onClick={openDrawer}
              className="relative inline-flex flex-nowrap items-center gap-2 whitespace-nowrap shrink-0 rounded-full bg-ember px-3.5 py-2 text-xs sm:text-sm font-bold text-cream shadow-sm hover:bg-ember-dark transition cursor-pointer"
              aria-label="Open basket"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap font-mono tabular-nums">
                {hydrated && itemCount > 0 ? formatAUD(subtotalCents) : 'Order'}
              </span>
              {hydrated && itemCount > 0 && (
                <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-saffron px-1 font-mono text-[11px] font-extrabold text-char tabular-nums">
                  {itemCount}
                </span>
              )}
            </button>

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="inline-flex lg:hidden items-center justify-center rounded-xl border border-border-warm bg-white p-2 text-char hover:bg-cream-deep cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Secondary Navigation Bar underneath the Main Header */}
        <div className="border-t border-border-warm/80 bg-cream-deep/85">
          <nav
            aria-label="Offers and highlights"
            className="mx-auto flex max-w-7xl items-center gap-1 sm:gap-2 overflow-x-auto px-4 sm:px-6 py-1.5 no-scrollbar"
          >
            {SECONDARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition',
                    isActive
                      ? 'bg-ember text-cream'
                      : 'text-char/85 hover:bg-white hover:text-ember'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 text-ember shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Dynamic Free Delivery Progress Bar (shown ONLY when enabled AND basket has items) */}
        {freeDeliveryEval?.active && (
          <div
            data-testid="free-delivery-progress-bar"
            role="status"
            aria-live="polite"
            className={cn(
              'border-t transition-colors duration-300',
              freeDeliveryEval.qualified
                ? 'border-herb/30 bg-herb/10'
                : 'border-saffron/35 bg-white'
            )}
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={cn(
                    'flex items-center gap-1.5 font-bold',
                    freeDeliveryEval.qualified ? 'text-herb' : 'text-char'
                  )}
                >
                  <Truck
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      freeDeliveryEval.qualified ? 'text-herb' : 'text-ember'
                    )}
                  />
                  <span>{freeDeliveryEval.formattedLine}</span>
                </span>
                {freeDeliveryEval.qualified ? (
                  <span className="rounded-full bg-herb px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-cream">
                    FREE
                  </span>
                ) : (
                  <span className="font-mono text-[11px] font-bold text-smoke tabular-nums">
                    {formatAUD(subtotalCents)} / {formatAUD(freeDeliveryEval.thresholdCents)}
                  </span>
                )}
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={freeDeliveryEval.progressPct}
                aria-label="Free delivery progress"
                className={cn(
                  'h-1.5 w-full overflow-hidden rounded-full',
                  freeDeliveryEval.qualified ? 'bg-herb/20' : 'bg-cream-deep'
                )}
              >
                <div
                  data-testid="free-delivery-progress-fill"
                  className={cn(
                    'h-full rounded-full transition-all duration-500 ease-out',
                    freeDeliveryEval.qualified
                      ? 'bg-herb'
                      : 'bg-gradient-to-r from-ember to-saffron'
                  )}
                  style={{ width: `${freeDeliveryEval.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Mobile Drawer Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-border-warm bg-cream px-4 py-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openFulfilmentModal();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border-warm bg-white px-3.5 py-2.5 text-sm font-semibold text-char"
            >
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-ember" />
                {fulfilmentLabel} · {timing === 'ASAP' ? 'ASAP' : 'Scheduled'}
              </span>
              <span className="text-xs font-bold text-ember">Change</span>
            </button>

            <nav className="flex flex-col gap-1">
              {fallbackNav.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'rounded-xl px-3.5 py-2.5 text-sm font-semibold',
                    pathname === item.href
                      ? 'bg-char text-saffron'
                      : 'text-char hover:bg-cream-deep'
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/track"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-char hover:bg-cream-deep"
              >
                Track Order
              </Link>
              <Link
                href="/star-rewards"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-char hover:bg-cream-deep"
              >
                Star Rewards Club
              </Link>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
