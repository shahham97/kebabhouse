'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
  Sparkles,
  Star,
  Gift,
  UtensilsCrossed,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAUD } from '@/lib/money';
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
}

const SECONDARY_NAV_ITEMS = [
  { label: 'Deals', href: '/deals', icon: Tag },
  { label: 'Promotions', href: '/deals#promotions', icon: Sparkles },
  { label: 'Welcome Offers', href: '/deals#welcome-offers', icon: Gift },
  { label: 'Star of the Week', href: '/deals#star-of-the-week', icon: Star },
  { label: 'Catering', href: '/catering', icon: UtensilsCrossed },
];

export function StoreHeader({
  storeName,
  announcements,
  navItems,
}: StoreHeaderProps) {
  const pathname = usePathname();
  const {
    itemCount,
    subtotalCents,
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

  // Keep main navigation clean and exclude any separate dedicated "Promo Codes" page link
  const baseNav: NavLinkItem[] =
    navItems.length > 0
      ? navItems.filter(
          (item) =>
            !item.href.toLowerCase().includes('promo-code') &&
            !item.label.toLowerCase().includes('promo code')
        )
      : [
          { id: 'menu', label: 'Menu', href: '/menu' },
          { id: 'catering', label: 'Catering', href: '/catering' },
          { id: 'deals', label: 'Deals', href: '/deals' },
          { id: 'reviews', label: 'Reviews', href: '/reviews' },
          { id: 'about', label: 'About', href: '/about' },
          { id: 'contact', label: 'Contact', href: '/contact' },
        ];

  // Ensure Catering & Reviews are reachable from primary nav if CMS hasn't added them yet
  const fallbackNav = [...baseNav];
  if (!fallbackNav.some((i) => i.href === '/catering')) {
    const dealsIdx = fallbackNav.findIndex((i) => i.href === '/deals');
    fallbackNav.splice(dealsIdx >= 0 ? dealsIdx + 1 : fallbackNav.length, 0, {
      id: 'catering',
      label: 'Catering',
      href: '/catering',
    });
  }
  if (!fallbackNav.some((i) => i.href === '/reviews')) {
    const aboutIdx = fallbackNav.findIndex((i) => i.href === '/about');
    fallbackNav.splice(aboutIdx >= 0 ? aboutIdx : fallbackNav.length, 0, {
      id: 'reviews',
      label: 'Reviews',
      href: '/reviews',
    });
  }

  const fulfilmentLabel =
    fulfilment === 'DELIVERY'
      ? postcode
        ? `Delivery ${postcode}`
        : 'Delivery'
      : 'Pickup';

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
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-saffron" />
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

      {/* Warm Char / Saffron Announcement Bar */}
      {primaryAnnouncement && !appliedPromo && (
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
        <div className="mx-auto flex h-16 sm:h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center group shrink-0" aria-label={storeName}>
            <Image
              src="/images/logo-transparent.png"
              alt={`${storeName} logo`}
              width={96}
              height={63}
              sizes="96px"
              priority
              className="h-12 sm:h-14 w-auto object-contain drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
            />
          </Link>

          {/* Desktop CMS Nav Links */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            {fallbackNav.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-sm font-semibold transition',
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
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Interactive Fulfilment Chip */}
            <button
              type="button"
              onClick={openFulfilmentModal}
              className="hidden md:flex items-center gap-1.5 rounded-full border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-char shadow-xs hover:border-ember transition cursor-pointer"
            >
              {fulfilment === 'DELIVERY' ? (
                <Truck className="h-3.5 w-3.5 text-ember" />
              ) : (
                <Store className="h-3.5 w-3.5 text-ember" />
              )}
              <span>{fulfilmentLabel}</span>
              <span className="text-smoke">· {timing === 'ASAP' ? 'ASAP' : 'Scheduled'}</span>
              <span className="ml-1 text-ember font-bold">Change</span>
            </button>

            {/* Track Order Link */}
            <Link
              href="/track"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-char hover:border-ember hover:text-ember transition"
            >
              <PackageSearch className="h-3.5 w-3.5 text-ember" />
              <span>Track Order</span>
            </Link>

            {/* Star Rewards Subscription Link (no customer login/accounts) */}
            <Link
              href="/star-rewards"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-saffron/45 bg-saffron/15 px-3 py-1.5 text-xs font-semibold text-char hover:bg-saffron/30 transition"
            >
              <Award className="h-3.5 w-3.5 text-ember" />
              <span>Star Rewards</span>
            </Link>

            {/* Basket Button */}
            <button
              type="button"
              onClick={openDrawer}
              className="relative flex items-center gap-2 rounded-full bg-ember px-3.5 py-2 text-xs sm:text-sm font-bold text-cream shadow-sm hover:bg-ember-dark transition cursor-pointer"
              aria-label="Open basket"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="font-mono tabular-nums">
                {hydrated && itemCount > 0 ? formatAUD(subtotalCents) : 'Order'}
              </span>
              {hydrated && itemCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-saffron px-1 font-mono text-[11px] font-extrabold text-char tabular-nums">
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
