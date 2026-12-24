import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Flame,
  ArrowRight,
  ShieldCheck,
  Clock,
  MapPin,
  Phone,
  Truck,
  Store,
  Tag,
  Award,
  UtensilsCrossed,
  ChefHat,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  getActiveCoupons,
  getActiveDeals,
  getApprovedReviews,
  getBestSellers,
  getFeaturedCategories,
  getFeaturedSectionProducts,
  getHeroFeaturedSpotlight,
  getStorefrontContext,
} from '@/modules/storefront/queries';
import { BestSellerGrid } from '@/components/storefront/MenuBrowser';
import { FeaturedCarouselSection } from '@/components/storefront/FeaturedCarouselSection';
import { RevealOnScroll } from '@/components/storefront/MotionPrimitives';
import { ReviewsCarousel } from '@/components/storefront/ReviewsCarousel';
import {
  buildRestaurantJsonLd,
  buildWebSiteJsonLd,
  CANBERRA_GUIDES,
  DELIVERY_SUBURBS,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  kebabs: '/images/kebab-wrap.jpg',
  'kebab-rolls': '/images/kebab-wrap.jpg',
  'charcoal-kebabs': '/images/kebab-wrap.jpg',
  hsp: '/images/hsp-box.jpg',
  'snack-packs': '/images/hsp-box.jpg',
  'halal-snack-packs': '/images/hsp-box.jpg',
  pide: '/images/turkish-pizza.jpg',
  'turkish-pide': '/images/turkish-pizza.jpg',
  'turkish-pides': '/images/turkish-pizza.jpg',
  'gourmet-pizzas': '/images/turkish-pizza.jpg',
  gozleme: '/images/turkish-pizza.jpg',
  plates: '/images/grill-plate.jpg',
  'grill-plates': '/images/grill-plate.jpg',
  'mains-skewers': '/images/grill-plate.jpg',
  'lunch-boxes': '/images/grill-plate.jpg',
  burgers: '/images/kebab-wrap.jpg',
  banquets: '/images/grill-plate.jpg',
  sides: '/images/sides-chips.jpg',
  'hot-entrees': '/images/sides-chips.jpg',
  'homemade-dips': '/images/sides-chips.jpg',
  'bread-and-kids': '/images/turkish-pizza.jpg',
  beverages: '/images/sides-chips.jpg',
  desserts: '/images/sides-chips.jpg',
  sauces: '/images/sides-chips.jpg',
  'catering-menu': '/images/grill-plate.jpg',
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default async function HomePage() {
  const [
    ctx,
    deals,
    coupons,
    bestSellers,
    featuredCategories,
    heroSpotlight,
    approvedReviews,
    featuredProducts,
  ] = await Promise.all([
    getStorefrontContext(),
    getActiveDeals(),
    getActiveCoupons(),
    getBestSellers(),
    getFeaturedCategories(),
    getHeroFeaturedSpotlight(),
    getApprovedReviews(),
    getFeaturedSectionProducts(),
  ]);

  const websiteJsonLd = buildWebSiteJsonLd();
  const restaurantJsonLd = buildRestaurantJsonLd(ctx.store, ctx.openingHours, approvedReviews);

  const heroCardImage = heroSpotlight?.imageUrl || ctx.store.heroImageUrl || '/images/hero-grill.jpg';
  const heroCardEyebrow = heroSpotlight?.badgeText || 'Fresh Off The Spit';
  const heroCardTitle = heroSpotlight?.title || 'Carved To Order Daily';
  const heroCardBadge =
    heroSpotlight?.priceCents != null ? formatAUD(heroSpotlight.priceCents) : '100% Halal';

  const renderHeroFloatingCard = (isPriority: boolean) => {
    const inner = (
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-saffron/35 bg-char-soft shadow-2xl shadow-black/60">
        <Image
          src={heroCardImage}
          alt={heroSpotlight ? heroSpotlight.title : 'Star Kebab signature grill spread'}
          fill
          priority={isPriority}
          quality={75}
          unoptimized={heroCardImage.startsWith('/api/uploads/')}
          className="object-cover object-center transition duration-500 group-hover:scale-105"
          sizes="(max-width: 1024px) 92vw, 42vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-char/75 via-transparent to-transparent" />
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 rounded-2xl border border-cream/15 bg-char/90 px-4 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-saffron">
              {heroCardEyebrow}
            </p>
            <p className="font-display text-lg font-extrabold uppercase tracking-wide text-cream leading-tight truncate">
              {heroCardTitle}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-ember px-3 py-1 font-mono text-xs font-bold text-cream">
            {heroCardBadge}
          </span>
        </div>
      </div>
    );

    return (
      <div className="hero-card-float relative mx-auto max-w-md lg:max-w-none">
        {heroSpotlight ? (
          <Link href={heroSpotlight.href} className="group block">
            {inner}
          </Link>
        ) : (
          inner
        )}
      </div>
    );
  };

  return (
    <div className="bg-cream text-char">
      {/* JSON-LD Structured Data for Google Search & AI Overviews */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantJsonLd) }}
      />

      {/* EDITORIAL HERO — compact vertical spacing so full hero fits above the fold on desktop */}
      <section className="relative overflow-hidden bg-char text-cream">
        <div className="absolute inset-0 overflow-hidden">
          <Image
            src="/images/hero-kebab-steak-bg.jpg"
            alt="Star Kebab grilled kebab skewers and seared steak"
            fill
            priority
            quality={75}
            className="object-cover object-center scale-[1.03] opacity-55"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-char via-char/88 to-char/50" />
          <div className="absolute inset-0 bg-gradient-to-t from-char via-transparent to-char/45" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-saffron/40 bg-char/85 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.18em] text-saffron">
                <Flame className="h-3.5 w-3.5 text-ember" />
                {ctx.featureConfig.siteFormat.heroEyebrow}
              </div>

              {/* Smaller screens: floating showcase card right below eyebrow */}
              <div className="lg:hidden pt-1">{renderHeroFloatingCard(false)}</div>

              <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold uppercase leading-[0.95] tracking-tight text-cream drop-shadow-lg">
                CARVED FRESH{' '}
                <span className="text-saffron">OFF THE</span> SPIT
                <span className="sr-only">
                  {' '}
                  — 100% Halal Kebabs, HSP &amp; Turkish Pide in Gungahlin, Canberra
                </span>
              </h1>

              <p className="max-w-xl text-sm sm:text-base lg:text-lg leading-relaxed text-cream/85">
                Hand-stacked lamb &amp; chicken doner roasted fresh to order, loaded Halal Snack
                Packs dripping in garlic toum, and blistered stone-baked Turkish pide.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/menu"
                  className="btn-glow inline-flex items-center gap-2.5 rounded-full bg-ember px-6 py-3.5 font-display text-lg sm:text-xl font-bold uppercase tracking-wide text-cream shadow-xl shadow-ember/30 hover:bg-ember-dark"
                >
                  <Store className="h-5 w-5" />
                  Order Pickup
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  href="/menu?mode=delivery"
                  className="btn-glow inline-flex items-center gap-2.5 rounded-full border-2 border-saffron/70 bg-char/85 px-6 py-3.5 font-display text-lg sm:text-xl font-bold uppercase tracking-wide text-saffron hover:bg-saffron hover:text-char"
                >
                  <Truck className="h-5 w-5" />
                  Order Delivery
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs sm:text-sm text-cream/75">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-saffron" /> 100% Halal Certified
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-saffron" /> Open Fri–Sat till 2am
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-saffron" /> Shop 9, 33 Hibberson St, Gungahlin ACT
                </span>
              </div>

              {/* Dynamic Hero Promo Strip (Announcements & Active Coupons from Admin CMS/Deals) */}
              {(ctx.announcements.length > 0 || coupons.length > 0) && (
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-saffron/30 bg-char-soft/90 px-4 py-3">
                  {ctx.announcements[0] && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cream">
                      <Tag className="h-3.5 w-3.5 text-saffron shrink-0" />
                      {ctx.announcements[0].linkHref ? (
                        <Link
                          href={ctx.announcements[0].linkHref}
                          className="hover:text-saffron underline underline-offset-2"
                        >
                          {ctx.announcements[0].text}
                        </Link>
                      ) : (
                        <span>{ctx.announcements[0].text}</span>
                      )}
                    </span>
                  )}
                  {coupons.slice(0, 3).map((c) => (
                    <Link
                      key={c.id}
                      href={`/checkout?coupon=${encodeURIComponent(c.code)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-saffron/60 bg-saffron/15 px-3 py-1 text-xs font-bold text-saffron hover:bg-saffron hover:text-char transition"
                    >
                      <span className="font-mono">{c.code}</span>
                      <span>
                        · {c.kind === 'PERCENT' ? `${c.value}% OFF` : `${formatAUD(c.value)} OFF`}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Subtle Slowly Floating Hero Visual Showcase (desktop lg+) */}
            <div className="hidden lg:block lg:col-span-5">{renderHeroFloatingCard(true)}</div>
          </div>
        </div>
      </section>

      {/* FEATURED SECTION — AUTO-SLIDING CAROUSEL DIRECTLY BELOW HERO */}
      {featuredProducts.length > 0 && (
        <FeaturedCarouselSection products={featuredProducts} />
      )}

      {/* ACTIVE DEALS CAROUSEL */}
      {deals.length > 0 && (
        <section
          className={`relative z-10 mx-auto max-w-7xl px-4 sm:px-6 ${
            featuredProducts.length > 0 ? 'mt-4' : '-mt-6'
          }`}
        >
          <div className="rounded-3xl border border-border-warm bg-cream-deep p-5 sm:p-7 shadow-xl">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
                  <Tag className="h-3.5 w-3.5" /> Hot Off The Grill
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
                  Active Combos &amp; Deals
                </h2>
              </div>
              <Link
                href="/deals"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:text-ember-dark transition"
              >
                View All Deals &amp; Coupons <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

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
                      <Link
                        href="/menu"
                        className="btn-glow mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-char py-2.5 text-sm font-bold text-cream hover:bg-ember"
                      >
                        Order This Deal <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* POPULAR CATEGORIES 4-COL PHOTO GRID */}
      {featuredCategories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
                Explore The Menu
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
                Popular Categories
              </h2>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:text-ember-dark"
            >
              Full Menu <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredCategories.map((cat, idx) => {
              const img =
                cat.imageUrl ||
                CATEGORY_FALLBACK_IMAGES[cat.slug] ||
                cat.fallbackProductImageUrl ||
                '/images/kebab-wrap.jpg';
              return (
                <RevealOnScroll key={cat.id} delayMs={idx * 80}>
                  <Link
                    href={cat.href}
                    className="card-lift group relative block aspect-[4/5] overflow-hidden rounded-3xl bg-char shadow-md"
                  >
                  <Image
                    src={img}
                    alt={cat.name}
                    fill
                    unoptimized={img.startsWith('/api/uploads/')}
                    className="object-cover transition duration-500 group-hover:scale-105"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-char via-char/30 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 text-cream">
                    <span className="text-xs font-semibold uppercase tracking-widest text-saffron">
                      {cat.productCount > 0 ? `${cat.productCount} items` : 'Specials'}
                    </span>
                    <h3 className="mt-0.5 font-display text-3xl font-extrabold uppercase tracking-wide leading-none">
                      {cat.name}
                    </h3>
                    <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-cream/90 group-hover:text-saffron transition">
                      Explore <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  </Link>
                </RevealOnScroll>
              );
            })}
          </div>
        </section>
      )}

      {/* BEST SELLERS INTERACTIVE CARDS */}
      {bestSellers.length > 0 && (
        <section className="bg-cream-deep/60 border-y border-border-warm py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
                  Gungahlin Favourites
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
                  Crowd Best Sellers
                </h2>
              </div>
              <Link
                href="/menu"
                className="inline-flex items-center gap-1.5 rounded-full bg-char px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-saffron hover:bg-ember hover:text-cream transition"
              >
                See All Menu Items <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <BestSellerGrid products={bestSellers} />
          </div>
        </section>
      )}

      {/* STAR REWARDS LOYALTY PROMO BAND */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
        <div className="relative overflow-hidden rounded-3xl bg-char px-6 py-12 sm:px-12 sm:py-14 text-cream shadow-2xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(244,166,42,0.22) 0%, rgba(244,166,42,0) 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-16 h-72 w-72 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(200,64,30,0.32) 0%, rgba(200,64,30,0) 70%)',
            }}
          />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
                <Award className="h-4 w-4" /> Star Rewards Club
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-none">
                Earn Points On Every <span className="text-saffron">Kebab &amp; HSP</span>
              </h2>
              <p className="text-sm sm:text-base text-cream/80">
                Earn 1 Star Point for every $1 spent online. Hit 100 points and unlock $5 off your
                next grill feast — plus exclusive late-night member drops.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/star-rewards"
                className="inline-flex items-center gap-2 rounded-full bg-saffron px-7 py-3.5 font-display text-xl font-extrabold uppercase tracking-wide text-char shadow-lg transition hover:bg-cream"
              >
                <Award className="h-5 w-5" />
                Join Free Today
              </Link>
              <Link
                href="/deals"
                className="inline-flex items-center gap-2 rounded-full border border-cream/25 px-6 py-3.5 text-sm font-bold text-cream hover:border-saffron hover:text-saffron transition"
              >
                Explore Active Deals
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* WHY STAR KEBAB — 3-PILLAR STRIP */}
      <section className="border-t border-border-warm bg-white/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-border-warm bg-cream p-6 space-y-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-herb text-cream">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char">
                100% Halal Certified
              </h3>
              <p className="text-sm leading-relaxed text-smoke">
                Every lamb shoulder, chicken thigh &amp; beef skewer is sourced from certified
                Australian Halal farms and prepared fresh daily.
              </p>
            </div>

            <div className="rounded-2xl border border-border-warm bg-cream p-6 space-y-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ember text-cream">
                <Flame className="h-6 w-6" />
              </span>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char">
                Freshly Grilled To Order
              </h3>
              <p className="text-sm leading-relaxed text-smoke">
                Every kebab, skewer, and mixed grill plate is cooked fresh to order with traditional
                Turkish spices and house-made sauces.
              </p>
            </div>

            <div className="rounded-2xl border border-border-warm bg-cream p-6 space-y-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-char text-saffron">
                <Clock className="h-6 w-6" />
              </span>
              <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char">
                Open Late Fri–Sat 2am
              </h3>
              <p className="text-sm leading-relaxed text-smoke">
                Craving a loaded HSP or fresh Turkish pide in Gungahlin? Our grill stays fired up
                late every Friday and Saturday night.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* OUR CRAFT & SIGNATURE KITCHEN (SEO & Culinary Story Section) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
              <ChefHat className="h-4 w-4" /> Authentic Turkish Kitchen in Gungahlin
            </p>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char leading-none">
              Real Ingredients, <span className="text-ember">Zero Shortcuts</span>
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-smoke">
              At Star Kebab House on Hibberson Street, every dish starts from scratch each morning.
              We marinate 100% Australian Halal lamb shoulder and chicken thighs overnight in sumac,
              Aleppo pepper, Turkish oregano, and olive oil before carving them hot off the vertical
              rotisserie.
            </p>
            <p className="text-sm sm:text-base leading-relaxed text-smoke">
              Our traditional Turkish pide dough ferments for 24 hours so every boat-shaped crust
              blisters crisp in our stone deck oven, while our creamy garlic toum, smoky chilli, and
              hummus dips are whipped fresh in-house daily.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-2xl border border-border-warm bg-white p-4">
                <p className="font-display text-2xl font-extrabold text-ember">24hr</p>
                <p className="text-xs font-semibold text-char">Slow-Fermented Pide Dough</p>
              </div>
              <div className="rounded-2xl border border-border-warm bg-white p-4">
                <p className="font-display text-2xl font-extrabold text-herb">100%</p>
                <p className="text-xs font-semibold text-char">Certified Halal Kitchen</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            <div className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-border-warm bg-char shadow-md">
              <Image
                src="/images/turkish-pizza.jpg"
                alt="Stone-baked Turkish pide fresh from the oven"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 50vw, 25vw"
              />
            </div>
            <div className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-border-warm bg-char shadow-md mt-6">
              <Image
                src="/images/hsp-box.jpg"
                alt="Loaded Halal Snack Pack with melted cheese and signature sauces"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 50vw, 25vw"
              />
            </div>
          </div>
        </div>
      </section>

      {/* CATERING & GROUP BANQUETS HIGHLIGHT */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-14">
        <div className="rounded-3xl border border-border-warm bg-cream-deep p-6 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
              <UtensilsCrossed className="h-3.5 w-3.5" /> Office Lunches, Family Feasts &amp; Events
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
              Halal Catering &amp; Turkish Group Banquets
            </h2>
            <p className="text-sm text-smoke">
              Feeding 6 to 250+ guests in Gungahlin or Canberra? Explore our transparent per-person
              catering packages featuring warm Turkish bread, homemade dips, mixed grill platters,
              and pistachio baklava.
            </p>
          </div>
          <Link
            href="/catering"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-char px-6 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-saffron hover:bg-ember hover:text-cream transition"
          >
            <UtensilsCrossed className="h-4 w-4" /> Explore Catering Packages <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* DYNAMIC APPROVED CUSTOMER REVIEWS CAROUSEL */}
      <ReviewsCarousel reviews={approvedReviews} />

      {/* LOCATION & HOURS BLOCK */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 items-stretch">
          <div className="rounded-3xl border border-border-warm bg-white p-7 sm:p-9 space-y-6 shadow-xs">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">Visit Us</p>
              <h2 className="font-display text-4xl font-extrabold uppercase tracking-wide text-char">
                Hibberson Street, Gungahlin ACT
              </h2>
            </div>

            <div className="space-y-3 text-sm text-char">
              <p className="flex items-start gap-3">
                <MapPin className="h-5 w-5 shrink-0 text-ember mt-0.5" />
                <span>{ctx.store.address}</span>
              </p>
              <p className="flex items-center gap-3">
                <Phone className="h-5 w-5 shrink-0 text-ember" />
                <a href={`tel:${ctx.store.phone.replace(/[^0-9+]/g, '')}`} className="font-semibold hover:text-ember">
                  {ctx.store.phone}
                </a>
              </p>
            </div>

            <div className="border-t border-border-warm pt-5">
              <h3 className="font-display text-lg font-bold uppercase tracking-wide text-char mb-3">
                Delivery Zones
              </h3>
              <div className="space-y-2">
                {ctx.deliveryZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream px-4 py-2.5 text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-bold text-char">{zone.name}</span>
                      <span className="ml-2 font-mono text-xs text-smoke">
                        ({zone.postcodes})
                      </span>
                    </div>
                    <span className="font-mono font-bold text-ember tabular-nums">
                      {formatAUD(zone.feeCents)} · ~{zone.travelMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-char p-7 sm:p-9 text-cream flex flex-col justify-between shadow-xl">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-saffron">
                Trading Hours
              </p>
              <h2 className="font-display text-4xl font-extrabold uppercase tracking-wide mt-1">
                Fresh Off The Fire Daily
              </h2>
              <ul className="mt-6 space-y-2.5 text-sm">
                {ctx.openingHours.map((h) => {
                  const late = h.dayOfWeek === 5 || h.dayOfWeek === 6;
                  return (
                    <li
                      key={h.dayOfWeek}
                      className="flex items-center justify-between border-b border-cream/10 pb-2"
                    >
                      <span className={late ? 'font-bold text-saffron' : 'text-cream/80'}>
                        {DAY_NAMES[h.dayOfWeek]}
                      </span>
                      <span className="font-mono text-xs sm:text-sm tabular-nums">
                        {h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/menu"
                className="btn-glow inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 font-display text-lg font-bold uppercase tracking-wide text-cream hover:bg-ember-dark"
              >
                Order Online Now <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-full border border-cream/25 px-5 py-3 text-sm font-semibold text-cream hover:border-saffron hover:text-saffron transition"
              >
                Directions &amp; Contact
              </Link>
            </div>
          </div>
        </div>
      </section>
      {/* LOCAL DELIVERY SUBURBS & CANBERRA FOOD GUIDES HUB (Internal Link Architecture) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16">
        <div className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
                Direct North Canberra Delivery · Postcodes 2911–2914
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
                Suburbs We Deliver To
              </h2>
            </div>
            <Link
              href="/delivery"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:text-ember-dark"
            >
              All Delivery Areas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {DELIVERY_SUBURBS.map((suburb) => (
              <Link
                key={suburb.slug}
                href={`/delivery/${suburb.slug}`}
                className="rounded-full border border-border-warm bg-cream px-3.5 py-1.5 text-xs font-bold text-char hover:border-ember hover:bg-ember/5 hover:text-ember transition"
              >
                {suburb.name} {suburb.postcode}
              </Link>
            ))}
          </div>

          <div className="border-t border-border-warm pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-smoke mr-1">
                Canberra Guides:
              </span>
              {CANBERRA_GUIDES.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/guides/${guide.slug}`}
                  className="font-semibold text-char underline decoration-border-warm underline-offset-4 hover:text-ember hover:decoration-ember transition"
                >
                  {guide.eyebrow}
                </Link>
              ))}
            </div>
            <Link
              href="/faq"
              className="shrink-0 text-xs font-bold text-ember hover:underline"
            >
              Read 18 FAQs →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
