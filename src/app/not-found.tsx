import React from 'react';
import Link from 'next/link';
import { ArrowRight, Flame, Home, PackageSearch, Sparkles, UtensilsCrossed } from 'lucide-react';
import { getPublicSpendRewardForStorefront, getStorefrontContext } from '@/modules/storefront/queries';
import { getPublicMealUpsellData } from '@/modules/meal-upsell/queries';
import { CartProvider } from '@/components/storefront/CartProvider';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';
import { DisheartenedKebabMascot } from '@/components/storefront/DisheartenedKebabMascot';

const FALLBACK_STORE = {
  name: 'Star Kebab House',
  abn: '51 824 753 556',
  phone: '(02) 5136 1143',
  email: 'support@starkebabhouse.com.au',
  address: 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912',
};

const FALLBACK_HOURS = [
  { dayOfWeek: 0, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 1, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 2, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 3, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 4, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 5, openTime: '10:00', closeTime: '21:00', isClosed: false },
  { dayOfWeek: 6, openTime: '10:00', closeTime: '21:00', isClosed: false },
];

export default async function NotFound() {
  let store = FALLBACK_STORE;
  let openingHours = FALLBACK_HOURS;
  let announcements: Array<{ id: string; text: string; linkHref: string | null }> = [];
  let headerNav: Array<{ id: string; label: string; href: string }> = [];
  let footerNav: Array<{ id: string; label: string; href: string }> = [];
  let supportEmail = FALLBACK_STORE.email;
  let mealUpsellData: Awaited<ReturnType<typeof getPublicMealUpsellData>> | undefined;
  let freeDeliveryConfig: import('@/lib/free-delivery').FreeDeliveryConfig | undefined;
  let spendReward: import('@/modules/storefront/queries').PublicSpendReward | null = null;

  try {
    const ctx = await getStorefrontContext();
    store = ctx.store;
    openingHours = ctx.openingHours;
    announcements = ctx.announcements.map((a) => ({
      id: a.id,
      text: a.text,
      linkHref: a.linkHref,
    }));
    headerNav = ctx.headerNav.map((n) => ({
      id: n.id,
      label: n.label,
      href: n.href,
    }));
    footerNav = ctx.footerNav.map((n) => ({
      id: n.id,
      label: n.label,
      href: n.href,
    }));
    supportEmail = ctx.featureConfig.mailConfig.supportEmail || ctx.store.email;
    freeDeliveryConfig = ctx.featureConfig.freeDelivery;
    [mealUpsellData, spendReward] = await Promise.all([
      getPublicMealUpsellData(ctx.store.id),
      getPublicSpendRewardForStorefront(),
    ]);
  } catch {
    // Graceful static fallback during build or transient DB outage
  }

  return (
    <CartProvider mealUpsellData={mealUpsellData} freeDeliveryConfig={freeDeliveryConfig} spendReward={spendReward}>
      <div className="flex min-h-screen flex-col bg-cream text-char">
        <StoreHeader
          storeName={store.name}
          announcements={announcements}
          navItems={headerNav}
          freeDeliveryConfig={freeDeliveryConfig}
          spendReward={spendReward}
        />

        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12 sm:py-20">
          <section className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-border-warm bg-white shadow-[0_24px_60px_-24px_rgba(28,20,18,0.18)]">
            {/* Top dark charcoal accent strip */}
            <div className="bg-char px-6 py-4 sm:px-10 flex items-center justify-between gap-3 border-b border-saffron/20">
              <span className="inline-flex items-center gap-2 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
                <Flame className="h-3.5 w-3.5" /> Error 404 · Page Not Found
              </span>
              <span className="font-mono text-xs text-cream/60 hidden sm:inline">
                {store.name}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 px-6 py-10 sm:px-10 sm:py-12">
              {/* Animated Disheartened Character */}
              <div className="md:col-span-5 flex flex-col items-center justify-center">
                <DisheartenedKebabMascot />
                <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-smoke/80">
                  *sigh*... nothing on this skewer
                </p>
              </div>

              {/* Copy & CTAs */}
              <div className="md:col-span-7 text-center md:text-left space-y-5">
                <div className="space-y-2">
                  <p className="font-display text-7xl sm:text-8xl font-extrabold leading-none tracking-tight text-ember">
                    404
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char leading-tight">
                    Oops! This Page Fell Off the Spit
                  </h1>
                  <p className="text-sm sm:text-base leading-relaxed text-smoke max-w-xl mx-auto md:mx-0">
                    Our little grill chef looked everywhere, but we couldn&apos;t find the page
                    you were looking for. It may have been moved, renamed, or never existed —
                    don&apos;t stay hungry, the charcoal grill is hot and ready.
                  </p>
                </div>

                {/* Primary & Secondary Actions */}
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1">
                  <Link
                    href="/menu"
                    className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream shadow-lg shadow-ember/25 transition hover:bg-ember-dark"
                  >
                    <UtensilsCrossed className="h-4 w-4" />
                    Explore Full Menu
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    href="/"
                    className="inline-flex items-center gap-2 rounded-full border border-border-warm bg-cream px-5 py-3 text-sm font-bold text-char transition hover:border-char/30 hover:bg-cream-deep"
                  >
                    <Home className="h-4 w-4 text-ember" />
                    Back to Home
                  </Link>
                </div>

                {/* Helpful Quick Links */}
                <div className="pt-4 border-t border-border-warm/80 flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-2 text-xs font-semibold text-smoke">
                  <Link
                    href="/deals"
                    className="inline-flex items-center gap-1.5 hover:text-ember transition"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-saffron" />
                    Hot Deals &amp; Banquets
                  </Link>
                  <Link
                    href="/track"
                    className="inline-flex items-center gap-1.5 hover:text-ember transition"
                  >
                    <PackageSearch className="h-3.5 w-3.5 text-ember" />
                    Track Your Order
                  </Link>
                  <Link
                    href="/contact"
                    className="hover:text-ember transition"
                  >
                    Contact &amp; Hours
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>

        <StoreFooter
          store={store}
          openingHours={openingHours}
          supportEmail={supportEmail}
          footerNav={footerNav}
        />
      </div>
    </CartProvider>
  );
}
