import type { PublicMenuCategory, PublicProduct } from '@/modules/storefront/queries';
import {
  DELIVERY_SUBURBS,
  STAR_KEBAB_FAQS,
  type CanberraGuide,
  type DeliverySuburb,
  type FaqEntry,
} from '@/lib/seo-data';

export { STAR_KEBAB_FAQS, DELIVERY_SUBURBS, CANBERRA_GUIDES } from '@/lib/seo-data';
export type { FaqEntry, DeliverySuburb, CanberraGuide } from '@/lib/seo-data';

const DEFAULT_PRODUCTION_URL = 'https://www.starkebabhouse.com.au';

function resolveSiteUrl(): string {
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL];
  for (const raw of candidates) {
    const trimmed = raw?.trim().replace(/\/$/, '');
    if (!trimmed) continue;
    try {
      const { hostname } = new URL(trimmed);
      if (
        hostname.toLowerCase() === 'starkebabhouse.com.au' ||
        hostname.toLowerCase() === 'www.starkebabhouse.com.au'
      ) {
        return DEFAULT_PRODUCTION_URL;
      }
    } catch {
      continue;
    }
  }
  return DEFAULT_PRODUCTION_URL;
}

export const SITE_URL = resolveSiteUrl();

/**
 * External entity profile links for Knowledge Graph & GEO sameAs reconciliation.
 * Defaults to the verified live profiles and allows environment variable overrides.
 */
export const DEFAULT_GOOGLE_MAPS_URL = 'https://www.google.com/maps?cid=10992996445507251162';
export const DEFAULT_FACEBOOK_URL = 'https://www.facebook.com/p/Star-Kebab-House-61577253317073/';
export const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/starkebabhousegungahlin/';
export const DEFAULT_TIKTOK_URL = 'https://www.tiktok.com/@starkebabhouse';

export function getSameAsUrls(): string[] {
  const candidates = [
    process.env.NEXT_PUBLIC_GBP_URL || DEFAULT_GOOGLE_MAPS_URL,
    process.env.NEXT_PUBLIC_FACEBOOK_URL || DEFAULT_FACEBOOK_URL,
    process.env.NEXT_PUBLIC_INSTAGRAM_URL || DEFAULT_INSTAGRAM_URL,
    process.env.NEXT_PUBLIC_TIKTOK_URL || DEFAULT_TIKTOK_URL,
    process.env.NEXT_PUBLIC_UBEREATS_URL,
    process.env.NEXT_PUBLIC_DOORDASH_URL,
    process.env.NEXT_PUBLIC_TRIPADVISOR_URL,
  ];
  const valid = candidates
    .map((u) => u?.trim())
    .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));
  return Array.from(new Set(valid));
}

const SCHEMA_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function absoluteUrl(pathOrUrl?: string | null): string | undefined {
  if (!pathOrUrl) return undefined;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: 'Star Kebab House Gungahlin',
    alternateName: ['Star Kebab House', 'Star Kebab', 'Star Kebab House Pizza & Grill'],
    url: SITE_URL,
    inLanguage: 'en-AU',
    publisher: { '@id': `${SITE_URL}/#restaurant` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/menu?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export interface SchemaReviewInput {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  customerName: string;
  createdAt: Date | string;
}

export function buildRestaurantJsonLd(
  store: {
    name: string;
    phone: string;
    email: string;
    address: string;
    heroImageUrl?: string | null;
  },
  openingHours: Array<{ dayOfWeek: number; openTime: string; closeTime: string; isClosed: boolean }>,
  approvedReviews?: SchemaReviewInput[]
) {
  const sameAs = getSameAsUrls();
  const validReviews = (approvedReviews ?? []).filter(
    (r) => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5
  );

  const aggregateRating =
    validReviews.length > 0
      ? {
          '@type': 'AggregateRating',
          ratingValue: (
            validReviews.reduce((sum, r) => sum + r.rating, 0) / validReviews.length
          ).toFixed(1),
          reviewCount: validReviews.length,
          bestRating: '5',
          worstRating: '1',
        }
      : undefined;

  const reviewNodes =
    validReviews.length > 0
      ? validReviews.slice(0, 6).map((rev) => ({
          '@type': 'Review',
          author: {
            '@type': 'Person',
            name: rev.customerName || 'Verified Customer',
          },
          datePublished: new Date(rev.createdAt).toISOString().split('T')[0],
          name: rev.title || undefined,
          reviewBody: rev.comment,
          reviewRating: {
            '@type': 'Rating',
            ratingValue: String(rev.rating),
            bestRating: '5',
            worstRating: '1',
          },
        }))
      : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': ['Restaurant', 'FastFoodRestaurant'],
    '@id': `${SITE_URL}/#restaurant`,
    name: store.name || 'Star Kebab House',
    alternateName: ['Star Kebab House Gungahlin', 'Star Kebab House — Pizza & Grill'],
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/images/logo-transparent.png`,
    },
    image: [
      `${SITE_URL}/images/hero-kebab-steak-bg.jpg`,
      `${SITE_URL}${store.heroImageUrl || '/images/hero-grill.jpg'}`,
      `${SITE_URL}/images/kebab-wrap.jpg`,
      `${SITE_URL}/images/hsp-box.jpg`,
      `${SITE_URL}/images/turkish-pizza.jpg`,
      `${SITE_URL}/images/grill-plate.jpg`,
    ],
    description:
      'Authentic 100% Halal Turkish kebabs, Halal Snack Packs (HSP), stone-baked Turkish pide, gourmet pizzas, handmade gozleme, grilled skewers, banquets, and baklava at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912. Open 7 days a week, 10:00am – 9:00pm. Order direct online for fast pickup or North Canberra delivery.',
    telephone: store.phone || '+61 2 5136 1143',
    email:
      !store.email || store.email.trim().toLowerCase() === 'info@starkebabhouse.au'
        ? 'support@starkebabhouse.com.au'
        : store.email,
    priceRange: '$$',
    currenciesAccepted: 'AUD',
    paymentAccepted: 'Cash, Credit Card, Debit Card, EFTPOS, Apple Pay, Google Pay, PayPal',
    smokingAllowed: false,
    servesCuisine: [
      'Turkish',
      'Middle Eastern',
      'Halal',
      'Kebab',
      'Halal Snack Pack',
      'Turkish Pide',
      'Gourmet Pizza',
      'Gozleme',
      'Turkish Grill',
    ],
    knowsAbout: [
      '100% Halal Certified Turkish Cuisine',
      'Halal Snack Packs (HSP)',
      'Stone-Baked Turkish Pide',
      'Handmade Gozleme',
      'Charcoal Lamb & Chicken Skewers',
      'Halal Catering Canberra',
      'Halal Takeaway & Dinner Gungahlin',
    ],
    amenityFeature: [
      { '@type': 'LocationFeatureSpecification', name: '100% Halal Certified', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Direct Online Ordering', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Takeaway Pickup', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Local Delivery', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Dine-In Seating', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Open 7 Days 10am–9pm', value: true },
      { '@type': 'LocationFeatureSpecification', name: 'Group Banquet Catering', value: true },
    ],
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Shop 9, 33 Hibberson Street',
      addressLocality: 'Gungahlin',
      addressRegion: 'ACT',
      postalCode: '2912',
      addressCountry: 'AU',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: -35.1857,
      longitude: 149.1344,
    },
    hasMap: DEFAULT_GOOGLE_MAPS_URL,
    areaServed: [
      { '@type': 'City', name: 'Canberra, ACT' },
      ...DELIVERY_SUBURBS.map((suburb) => ({
        '@type': 'Place',
        name: `${suburb.name}, ACT ${suburb.postcode}`,
        address: {
          '@type': 'PostalAddress',
          addressLocality: suburb.name,
          addressRegion: 'ACT',
          postalCode: suburb.postcode,
          addressCountry: 'AU',
        },
      })),
    ],
    hasMenu: `${SITE_URL}/menu`,
    acceptsReservations: false,
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(aggregateRating ? { aggregateRating } : {}),
    ...(reviewNodes ? { review: reviewNodes } : {}),
    potentialAction: {
      '@type': 'OrderAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/menu`,
        inLanguage: 'en-AU',
        actionPlatform: [
          'http://schema.org/DesktopWebPlatform',
          'http://schema.org/MobileWebPlatform',
        ],
      },
      deliveryMethod: [
        'http://purl.org/goodrelations/v1#DeliveryModePickUp',
        'http://purl.org/goodrelations/v1#DeliveryModeOwnFleet',
      ],
    },
    openingHoursSpecification: openingHours
      .filter((h) => !h.isClosed)
      .map((h) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: SCHEMA_DAYS[h.dayOfWeek] ?? 'Monday',
        opens: h.openTime,
        closes: h.closeTime,
      })),
  };
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }> = STAR_KEBAB_FAQS) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

function buildMenuItemNode(prod: PublicProduct) {
  const orderable = prod.variants.filter((v) => v.isOrderable);
  const diets: string[] = [];
  if (prod.tags.includes('halal') || true) diets.push('https://schema.org/HalalDiet');
  if (prod.tags.includes('veg')) diets.push('https://schema.org/VegetarianDiet');

  const offers = prod.variants.map((v) => ({
    '@type': 'Offer',
    name: prod.variants.length > 1 ? `${prod.name} (${v.name})` : prod.name,
    url: `${SITE_URL}/menu/${prod.slug}`,
    priceCurrency: 'AUD',
    price: (v.priceCents / 100).toFixed(2),
    availability: v.isOrderable
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock',
    seller: { '@id': `${SITE_URL}/#restaurant` },
  }));

  return {
    '@type': 'MenuItem',
    name: prod.name,
    url: `${SITE_URL}/menu/${prod.slug}`,
    description: prod.description,
    image: absoluteUrl(prod.imageUrl),
    suitableForDiet: diets.length === 1 ? diets[0] : diets,
    offers: offers.length === 1 ? offers[0] : offers,
    ...(orderable.length === 0 ? { availability: 'https://schema.org/OutOfStock' } : {}),
  };
}

export function buildMenuJsonLd(categories: PublicMenuCategory[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${SITE_URL}/menu#menu`,
    name: 'Star Kebab House Gungahlin Full 100% Halal Menu',
    description:
      '100% Halal Turkish kebabs, Halal Snack Packs (HSP), Turkish pides, gourmet pizzas, gozleme, grilled skewers, burgers, banquets, dips, and baklava in Gungahlin ACT 2912.',
    url: `${SITE_URL}/menu`,
    inLanguage: 'en-AU',
    mainEntityOfPage: `${SITE_URL}/menu`,
    hasMenuSection: categories.map((cat) => ({
      '@type': 'MenuSection',
      name: cat.name,
      url: `${SITE_URL}/menu/category/${cat.slug}`,
      description: cat.description,
      hasMenuItem: cat.products.map(buildMenuItemNode),
    })),
  };
}

export function buildMenuCategoryJsonLd(category: PublicMenuCategory) {
  return {
    '@context': 'https://schema.org',
    '@type': 'MenuSection',
    '@id': `${SITE_URL}/menu/category/${category.slug}#section`,
    name: `${category.name} — Star Kebab House Gungahlin`,
    description:
      category.description ||
      `100% Halal ${category.name} freshly prepared to order at Star Kebab House Gungahlin ACT 2912.`,
    url: `${SITE_URL}/menu/category/${category.slug}`,
    inLanguage: 'en-AU',
    hasMenuItem: category.products.map(buildMenuItemNode),
  };
}

export function buildProductMenuItemJsonLd(product: PublicProduct, categorySlug: string) {
  const prices = product.variants.map((v) => v.priceCents);
  const lowPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const highPrice = prices.length > 0 ? Math.max(...prices) : 0;
  const anyOrderable = product.variants.some((v) => v.isOrderable);

  const diets: string[] = ['https://schema.org/HalalDiet'];
  if (product.tags.includes('veg')) diets.push('https://schema.org/VegetarianDiet');

  return {
    '@context': 'https://schema.org',
    '@type': ['MenuItem', 'Product'],
    '@id': `${SITE_URL}/menu/${product.slug}#item`,
    name: product.name,
    description:
      product.description ||
      `Fresh 100% Halal ${product.name} from Star Kebab House Gungahlin ACT 2912.`,
    url: `${SITE_URL}/menu/${product.slug}`,
    category: product.categoryName || categorySlug,
    image: absoluteUrl(product.imageUrl) || `${SITE_URL}/images/hero-grill.jpg`,
    brand: {
      '@type': 'Brand',
      name: 'Star Kebab House Gungahlin',
    },
    suitableForDiet: diets.length === 1 ? diets[0] : diets,
    offers:
      product.variants.length > 1
        ? {
            '@type': 'AggregateOffer',
            priceCurrency: 'AUD',
            lowPrice: (lowPrice / 100).toFixed(2),
            highPrice: (highPrice / 100).toFixed(2),
            offerCount: product.variants.length,
            availability: anyOrderable
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
            offers: product.variants.map((v) => ({
              '@type': 'Offer',
              name: `${product.name} — ${v.name}`,
              sku: v.sku,
              priceCurrency: 'AUD',
              price: (v.priceCents / 100).toFixed(2),
              availability: v.isOrderable
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
              url: `${SITE_URL}/menu/${product.slug}`,
              seller: { '@id': `${SITE_URL}/#restaurant` },
            })),
          }
        : {
            '@type': 'Offer',
            priceCurrency: 'AUD',
            price: (lowPrice / 100).toFixed(2),
            sku: product.variants[0]?.sku,
            availability: anyOrderable
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
            url: `${SITE_URL}/menu/${product.slug}`,
            seller: { '@id': `${SITE_URL}/#restaurant` },
          },
  };
}

export function buildCateringServiceJsonLd(
  packages: Array<{ name: string; price: string; description: string; minGuests: string }>
) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        '@id': `${SITE_URL}/catering#service`,
        name: '100% Halal Turkish Catering & Group Banquets — Canberra & Gungahlin',
        serviceType: 'Halal Food Catering',
        provider: { '@id': `${SITE_URL}/#restaurant` },
        areaServed: [
          { '@type': 'City', name: 'Gungahlin, ACT' },
          { '@type': 'City', name: 'Canberra, ACT' },
        ],
        description:
          'Authentic 100% Halal Turkish catering, corporate lunch platters, family feasts, Eid spreads, and group banquets for 6 to 250+ guests across Gungahlin and Canberra ACT.',
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'Star Kebab House Catering Packages',
          itemListElement: packages.map((pkg) => {
            const numericPrice = pkg.price.replace(/[^0-9.]/g, '');
            return {
              '@type': 'Offer',
              name: `${pkg.name} (${pkg.minGuests})`,
              description: pkg.description,
              url: `${SITE_URL}/catering#catering-enquiry`,
              ...(numericPrice
                ? {
                    priceCurrency: 'AUD',
                    price: numericPrice,
                  }
                : {}),
            };
          }),
        },
      },
      {
        '@type': 'HowTo',
        name: 'How to Book 100% Halal Turkish Catering in Canberra',
        step: [
          {
            '@type': 'HowToStep',
            position: 1,
            name: 'Share Your Event Details',
            text: 'Submit your event date, guest count, preferred catering package, and dietary requirements online or by calling (02) 5136 1143.',
          },
          {
            '@type': 'HowToStep',
            position: 2,
            name: 'Confirm Menu & Timing',
            text: 'Receive a tailored quote, tray breakdown, ABN GST tax invoice, and scheduled handover window from our Gungahlin catering team.',
          },
          {
            '@type': 'HowToStep',
            position: 3,
            name: 'Freshly Grilled & Handed Over Hot',
            text: 'Everything is grilled fresh off the spit and stone deck oven right before pickup or scheduled Canberra delivery.',
          },
        ],
      },
    ],
  };
}

export function buildDealsJsonLd(
  deals: Array<{ id: string; name: string; description: string; priceCents: number; imageUrl?: string | null }>
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Star Kebab House Gungahlin Active Deals & Combos',
    url: `${SITE_URL}/deals`,
    itemListElement: deals.map((deal, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Offer',
        name: deal.name,
        description: deal.description,
        priceCurrency: 'AUD',
        price: (deal.priceCents / 100).toFixed(2),
        availability: 'https://schema.org/InStock',
        url: `${SITE_URL}/deals`,
        seller: { '@id': `${SITE_URL}/#restaurant` },
        image: absoluteUrl(deal.imageUrl) || `${SITE_URL}/images/hsp-box.jpg`,
      },
    })),
  };
}

export function buildReviewsPageJsonLd(reviews: SchemaReviewInput[]) {
  const valid = reviews.filter((r) => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5);
  return {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${SITE_URL}/#restaurant`,
    name: 'Star Kebab House Gungahlin',
    url: SITE_URL,
    ...(valid.length > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: (valid.reduce((s, r) => s + r.rating, 0) / valid.length).toFixed(1),
            reviewCount: valid.length,
            bestRating: '5',
            worstRating: '1',
          },
          review: valid.slice(0, 15).map((rev) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: rev.customerName || 'Verified Customer' },
            datePublished: new Date(rev.createdAt).toISOString().split('T')[0],
            name: rev.title || undefined,
            reviewBody: rev.comment,
            reviewRating: {
              '@type': 'Rating',
              ratingValue: String(rev.rating),
              bestRating: '5',
              worstRating: '1',
            },
          })),
        }
      : {}),
  };
}

export function buildSuburbDeliveryJsonLd(
  suburb: DeliverySuburb,
  deliveryFeeCents?: number,
  minOrderCents?: number
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${SITE_URL}/delivery/${suburb.slug}#delivery`,
    name: `100% Halal Kebab, HSP & Turkish Pide Delivery to ${suburb.name} ACT ${suburb.postcode}`,
    serviceType: 'Halal Food Delivery',
    provider: { '@id': `${SITE_URL}/#restaurant` },
    areaServed: {
      '@type': 'Place',
      name: `${suburb.name}, ACT ${suburb.postcode}`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: suburb.name,
        addressRegion: 'ACT',
        postalCode: suburb.postcode,
        addressCountry: 'AU',
      },
    },
    ...(deliveryFeeCents != null
      ? {
          offers: {
            '@type': 'Offer',
            name: `Direct Delivery to ${suburb.name} (${suburb.postcode})`,
            priceCurrency: 'AUD',
            price: (deliveryFeeCents / 100).toFixed(2),
            description:
              minOrderCents != null
                ? `Minimum order $${(minOrderCents / 100).toFixed(2)} AUD. Estimated delivery ${suburb.driveMinutes}.`
                : `Estimated delivery ${suburb.driveMinutes}.`,
            url: `${SITE_URL}/menu?mode=delivery`,
          },
        }
      : {}),
  };
}

export function buildGuideArticleJsonLd(guide: CanberraGuide) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${SITE_URL}/guides/${guide.slug}#article`,
    headline: guide.title,
    description: guide.metaDescription,
    image: absoluteUrl(guide.heroImage),
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    inLanguage: 'en-AU',
    author: {
      '@type': 'Organization',
      name: 'Star Kebab House Gungahlin',
      url: SITE_URL,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Star Kebab House Gungahlin',
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/images/logo-transparent.png`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/guides/${guide.slug}`,
    },
  };
}
