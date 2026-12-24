import { describe, expect, it } from 'vitest';
import {
  buildHeroShowcaseSlides,
  DEFAULT_HERO_FALLBACK_SLIDES,
} from '@/lib/hero-slides';

const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;

describe('buildHeroShowcaseSlides', () => {
  it('places heroSpotlight first and fills subsequent slides with unique images', () => {
    const slides = buildHeroShowcaseSlides({
      heroSpotlight: {
        kind: 'DEAL',
        id: 'deal-spot',
        badgeText: "TODAY'S SPECIAL",
        title: 'Family Feast Combo',
        priceCents: 4990,
        imageUrl: '/api/uploads/spotlight.png',
        href: '/deals',
      },
      storeHeroImageUrl: '/images/hero-grill.jpg',
      deals: [
        {
          id: 'd1',
          name: 'Kebab Meal Deal',
          badgeText: 'Hot Deal',
          priceCents: 1990,
          imageUrl: '/images/kebab-wrap.jpg',
          isFeatured: true,
        },
      ],
      featuredProducts: [
        {
          id: 'p1',
          name: 'Loaded HSP',
          slug: 'loaded-hsp',
          categoryName: 'Snack Packs',
          imageUrl: '/images/hsp-box.jpg',
          soldOut: false,
          variants: [
            { priceCents: 1850, isOrderable: true },
            { priceCents: 1450, isOrderable: true },
          ],
        },
      ],
      formatPrice,
    });

    expect(slides[0]).toEqual({
      id: 'spotlight-deal-deal-spot',
      imageUrl: '/api/uploads/spotlight.png',
      alt: 'Family Feast Combo',
      eyebrow: "TODAY'S SPECIAL",
      title: 'Family Feast Combo',
      badge: '$49.90',
      href: '/deals',
    });

    expect(slides[1]).toMatchObject({
      id: 'deal-d1',
      imageUrl: '/images/kebab-wrap.jpg',
      badge: '$19.90',
      href: '/deals',
    });

    expect(slides[2]).toMatchObject({
      id: 'product-p1',
      imageUrl: '/images/hsp-box.jpg',
      eyebrow: 'Snack Packs',
      badge: '$14.50',
      href: '/menu/loaded-hsp',
    });

    const urls = slides.map((s) => s.imageUrl);
    expect(new Set(urls).size).toBe(urls.length);
    expect(slides.length).toBeGreaterThanOrEqual(4);
  });

  it('uses storeHeroImageUrl or default hero image when heroSpotlight is null', () => {
    const withStoreHero = buildHeroShowcaseSlides({
      heroSpotlight: null,
      storeHeroImageUrl: '/api/uploads/custom-hero.jpg',
      deals: [],
      featuredProducts: [],
      formatPrice,
    });

    expect(withStoreHero[0]).toEqual({
      id: 'store-hero',
      imageUrl: '/api/uploads/custom-hero.jpg',
      alt: 'Star Kebab signature grill spread',
      eyebrow: 'Fresh Off The Spit',
      title: 'Carved To Order Daily',
      badge: '100% Halal',
      href: null,
    });
    expect(withStoreHero.length).toBe(6);

    const withDefault = buildHeroShowcaseSlides({
      heroSpotlight: null,
      storeHeroImageUrl: '',
      deals: [],
      featuredProducts: [],
      formatPrice,
    });
    expect(withDefault[0]?.imageUrl).toBe('/images/hero-grill.jpg');
    expect(withDefault.length).toBe(DEFAULT_HERO_FALLBACK_SLIDES.length);
  });

  it('deduplicates duplicate imageUrls across spotlight, deals, products, and fallbacks', () => {
    const slides = buildHeroShowcaseSlides({
      heroSpotlight: {
        kind: 'PRODUCT',
        id: 'p-spot',
        badgeText: "TODAY'S FEATURED",
        title: 'Signature Kebab',
        priceCents: null,
        imageUrl: '/images/kebab-wrap.jpg',
        href: '/menu/signature-kebab',
      },
      storeHeroImageUrl: '/images/kebab-wrap.jpg',
      deals: [
        {
          id: 'd-dup',
          name: 'Duplicate Kebab Deal',
          badgeText: 'Deal',
          priceCents: 1500,
          imageUrl: ' /images/kebab-wrap.jpg ',
        },
        {
          id: 'd-uniq',
          name: 'Pide Deal',
          badgeText: 'Oven Fresh',
          priceCents: 2200,
          imageUrl: '/images/turkish-pizza.jpg',
        },
      ],
      featuredProducts: [
        {
          id: 'p-dup',
          name: 'Duplicate Pide',
          slug: 'dup-pide',
          categoryName: 'Pide',
          imageUrl: '/images/turkish-pizza.jpg',
          soldOut: false,
          variants: [{ priceCents: 1800, isOrderable: true }],
        },
      ],
      formatPrice,
    });

    const urls = slides.map((s) => s.imageUrl);
    expect(new Set(urls).size).toBe(urls.length);
    expect(slides[0]?.badge).toBe('100% Halal');
    expect(slides.find((s) => s.id === 'deal-d-dup')).toBeUndefined();
    expect(slides.find((s) => s.id === 'product-p-dup')).toBeUndefined();
  });

  it('excludes sold-out products', () => {
    const slides = buildHeroShowcaseSlides({
      heroSpotlight: null,
      storeHeroImageUrl: '/images/hero-grill.jpg',
      deals: [],
      featuredProducts: [
        {
          id: 'p-sold-out',
          name: 'Sold Out Dish',
          slug: 'sold-out-dish',
          categoryName: 'Specials',
          imageUrl: '/api/uploads/sold-out.jpg',
          soldOut: true,
          variants: [{ priceCents: 1990, isOrderable: false }],
        },
      ],
      formatPrice,
    });

    expect(slides.find((s) => s.id === 'product-p-sold-out')).toBeUndefined();
  });

  it('does not include the word "charcoal" in any fallback slide copy', () => {
    for (const slide of DEFAULT_HERO_FALLBACK_SLIDES) {
      const combined = `${slide.alt} ${slide.eyebrow} ${slide.title} ${slide.badge}`.toLowerCase();
      expect(combined).not.toContain('charcoal');
    }
  });
});
