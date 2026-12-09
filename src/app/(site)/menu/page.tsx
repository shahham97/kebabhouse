import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Flame, Tag, Ticket, ArrowRight } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  getActiveCoupons,
  getActiveDeals,
  getPublicMenu,
  getStorefrontContext,
} from '@/modules/storefront/queries';
import { MenuBrowser } from '@/components/storefront/MenuBrowser';
import { buildBreadcrumbJsonLd, buildMenuJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Full Menu — 100% Halal Kebabs, HSP, Turkish Pide & Pizza in Gungahlin',
  description:
    'Explore Star Kebab House Gungahlin’s full 100% Halal menu: Kebab Rolls, Regular & Large Halal Snack Packs (HSP), 14 Turkish Pides, 30+ Gourmet Pizzas, Gozleme, Charcoal Skewers, Burgers, Banquets, Dips & Baklava. Order online in Canberra ACT.',
  alternates: { canonical: '/menu' },
  openGraph: {
    title: 'Star Kebab House Gungahlin Full Menu — 100% Halal Kebabs, HSP, Pide & Pizza',
    description:
      'Authentic Turkish & charcoal grill dishes across 15 categories in Gungahlin ACT 2912. Order online for fast pickup or local delivery.',
    url: '/menu',
  },
};

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const [params, ctx, categories, deals, coupons] = await Promise.all([
    searchParams,
    getStorefrontContext(),
    getPublicMenu(),
    getActiveDeals(),
    getActiveCoupons(),
  ]);

  const menuJsonLd = buildMenuJsonLd(categories);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Menu', path: '/menu' },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(menuJsonLd) }}
      />
      {/* Page Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
            <Flame className="h-3.5 w-3.5" /> 100% Halal · Fresh Off The Spit
          </p>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide text-char leading-none mt-1">
            Star Kebab Menu
          </h1>
        </div>
        <p className="text-sm text-smoke max-w-md">
          All prices in AUD including GST. Tap any item to choose size, salads, sauces &amp; extras.
        </p>
      </div>

      {/* Menu Top Promo Bar (Announcements, Active Deals & Coupons) */}
      {(ctx.announcements.length > 0 || deals.length > 0 || coupons.length > 0) && (
        <div className="mb-6 rounded-2xl border border-saffron/40 bg-char px-4 py-3.5 text-cream shadow-sm space-y-2.5">
          {ctx.announcements[0] && (
            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Flame className="h-4 w-4 shrink-0 text-saffron" />
                {ctx.announcements[0].text}
              </span>
              <Link
                href="/deals"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-saffron hover:underline"
              >
                All Deals <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {deals.slice(0, 3).map((deal) => (
              <Link
                key={deal.id}
                href="/deals"
                className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 border border-cream/15 px-3 py-1 text-xs font-bold text-cream hover:border-saffron hover:text-saffron transition"
              >
                <Tag className="h-3 w-3 text-saffron" />
                <span>{deal.name}</span>
                <span className="font-mono text-saffron">{formatAUD(deal.priceCents)}</span>
              </Link>
            ))}

            {coupons.slice(0, 3).map((coupon) => (
              <Link
                key={coupon.id}
                href={`/checkout?coupon=${encodeURIComponent(coupon.code)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-saffron/60 bg-saffron/15 px-3 py-1 text-xs font-bold text-saffron hover:bg-saffron hover:text-char transition"
              >
                <Ticket className="h-3 w-3" />
                <span className="font-mono">{coupon.code}</span>
                <span>
                  ·{' '}
                  {coupon.kind === 'PERCENT'
                    ? `${coupon.value}% off`
                    : `${formatAUD(coupon.value)} off`}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Online Paused Banner */}
      {ctx.store.onlinePaused && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border-2 border-saffron bg-saffron/15 p-4 text-char">
          <AlertTriangle className="h-5 w-5 shrink-0 text-ember mt-0.5" />
          <div>
            <p className="font-display text-lg font-bold uppercase tracking-wide">
              ASAP Online Orders Temporarily Paused
            </p>
            <p className="text-sm text-char/85">
              {ctx.store.pauseMessage ||
                'Our charcoal grill is at peak capacity right now. You can still schedule a pre-order for later today!'}
            </p>
          </div>
        </div>
      )}

      <MenuBrowser
        categories={categories}
        initialCategorySlug={params.category}
        initialQuery={params.q}
      />
    </div>
  );
}
