export interface HeroShowcaseSlide {
  id: string;
  imageUrl: string;
  alt: string;
  eyebrow: string;
  title: string;
  badge: string;
  href: string | null;
}

export interface HeroSpotlightInput {
  kind: 'DEAL' | 'PRODUCT';
  id: string;
  badgeText: string;
  title: string;
  priceCents: number | null;
  imageUrl: string;
  href: string;
}

export interface HeroDealInput {
  id: string;
  name: string;
  badgeText: string;
  priceCents: number;
  imageUrl: string | null;
  isFeatured?: boolean;
}

export interface HeroProductInput {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  imageUrl: string | null;
  soldOut: boolean;
  variants: Array<{ priceCents: number; isOrderable: boolean }>;
}

export interface BuildHeroShowcaseSlidesParams {
  heroSpotlight: HeroSpotlightInput | null;
  storeHeroImageUrl: string | null | undefined;
  deals: HeroDealInput[];
  featuredProducts: HeroProductInput[];
  formatPrice: (cents: number) => string;
  maxSlides?: number;
}

export const DEFAULT_HERO_FALLBACK_SLIDES: HeroShowcaseSlide[] = [
  {
    id: 'fallback-hero-grill',
    imageUrl: '/images/hero-grill.jpg',
    alt: 'Star Kebab signature grill spread',
    eyebrow: 'Fresh Off The Spit',
    title: 'Carved To Order Daily',
    badge: '100% Halal',
    href: null,
  },
  {
    id: 'fallback-kebab-wrap',
    imageUrl: '/images/kebab-wrap.jpg',
    alt: 'Freshly carved doner kebab wrap',
    eyebrow: 'Hot Off The Rotisserie',
    title: 'Signature Doner Kebabs',
    badge: '100% Halal',
    href: '/menu',
  },
  {
    id: 'fallback-hsp-box',
    imageUrl: '/images/hsp-box.jpg',
    alt: 'Loaded Halal Snack Pack with house sauces',
    eyebrow: 'Gungahlin Favourite',
    title: 'Loaded Halal Snack Packs',
    badge: 'House Sauces',
    href: '/menu',
  },
  {
    id: 'fallback-turkish-pizza',
    imageUrl: '/images/turkish-pizza.jpg',
    alt: 'Stone-baked Turkish pide fresh from the oven',
    eyebrow: 'Stone Deck Oven',
    title: 'Blistered Turkish Pide',
    badge: '24hr Dough',
    href: '/menu',
  },
  {
    id: 'fallback-grill-plate',
    imageUrl: '/images/grill-plate.jpg',
    alt: 'Flame-grilled Turkish mixed grill plate',
    eyebrow: 'Flame-Grilled Daily',
    title: 'Mixed Grill Plates',
    badge: '100% Halal',
    href: '/menu',
  },
];

export function buildHeroShowcaseSlides({
  heroSpotlight,
  storeHeroImageUrl,
  deals,
  featuredProducts,
  formatPrice,
  maxSlides = 6,
}: BuildHeroShowcaseSlidesParams): HeroShowcaseSlide[] {
  if (maxSlides <= 0) return [];

  const slides: HeroShowcaseSlide[] = [];
  const seenUrls = new Set<string>();

  const pushUnique = (slide: HeroShowcaseSlide) => {
    if (slides.length >= maxSlides) return;
    const url = slide.imageUrl.trim();
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    slides.push({ ...slide, imageUrl: url });
  };

  // 1. Primary slot (Slide 0) preserves exact existing first-paint & admin CMS behavior.
  const storeHeroUrl = storeHeroImageUrl?.trim() || '';
  if (heroSpotlight) {
    const primaryUrl =
      heroSpotlight.imageUrl?.trim() || storeHeroUrl || '/images/hero-grill.jpg';
    pushUnique({
      id: `spotlight-${heroSpotlight.kind.toLowerCase()}-${heroSpotlight.id}`,
      imageUrl: primaryUrl,
      alt: heroSpotlight.title,
      eyebrow: heroSpotlight.badgeText || 'Fresh Off The Spit',
      title: heroSpotlight.title,
      badge:
        heroSpotlight.priceCents != null
          ? formatPrice(heroSpotlight.priceCents)
          : '100% Halal',
      href: heroSpotlight.href,
    });
  } else {
    pushUnique({
      id: 'store-hero',
      imageUrl: storeHeroUrl || '/images/hero-grill.jpg',
      alt: 'Star Kebab signature grill spread',
      eyebrow: 'Fresh Off The Spit',
      title: 'Carved To Order Daily',
      badge: '100% Halal',
      href: null,
    });
  }

  // 2. Active deals (featured deals first) with non-empty unique image URLs.
  const sortedDeals = [...deals].sort(
    (a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
  );
  for (const deal of sortedDeals) {
    if (slides.length >= maxSlides) break;
    const img = deal.imageUrl?.trim();
    if (!img) continue;
    pushUnique({
      id: `deal-${deal.id}`,
      imageUrl: img,
      alt: deal.name,
      eyebrow: deal.badgeText || 'Hot Off The Grill',
      title: deal.name,
      badge: formatPrice(deal.priceCents),
      href: '/deals',
    });
  }

  // 3. Non-sold-out featured products with non-empty unique image URLs.
  for (const product of featuredProducts) {
    if (slides.length >= maxSlides) break;
    if (product.soldOut) continue;
    const img = product.imageUrl?.trim();
    if (!img) continue;
    const orderable = product.variants.filter((v) => v.isOrderable);
    const minOrderablePrice =
      orderable.length > 0 ? Math.min(...orderable.map((v) => v.priceCents)) : null;
    pushUnique({
      id: `product-${product.id}`,
      imageUrl: img,
      alt: product.name,
      eyebrow: product.categoryName || "Chef's Pick",
      title: product.name,
      badge: minOrderablePrice != null ? formatPrice(minOrderablePrice) : '100% Halal',
      href: `/menu/${product.slug}`,
    });
  }

  // 4. Fill remaining slots with signature fallback images.
  for (const fallback of DEFAULT_HERO_FALLBACK_SLIDES) {
    if (slides.length >= maxSlides) break;
    pushUnique(fallback);
  }

  return slides;
}
