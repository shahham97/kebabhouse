import type { PublicMenuCategory } from '@/modules/storefront/queries';

const DEFAULT_PRODUCTION_URL = 'https://www.starkebabhouse.com.au';

function resolveSiteUrl(): string {
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL];
  for (const raw of candidates) {
    const trimmed = raw?.trim().replace(/\/$/, '');
    if (!trimmed) continue;
    try {
      const { hostname } = new URL(trimmed);
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.endsWith('.vercel.app')
      ) {
        continue;
      }
      return trimmed;
    } catch {
      continue;
    }
  }
  return DEFAULT_PRODUCTION_URL;
}

export const SITE_URL = resolveSiteUrl();

export interface FaqEntry {
  question: string;
  answer: string;
}

export const STAR_KEBAB_FAQS: FaqEntry[] = [
  {
    question: 'Where is Star Kebab House located in Gungahlin?',
    answer:
      'Star Kebab House is located at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912, right in the heart of Gungahlin Town Centre near Marketplace Gungahlin in Canberra. You can call us directly on (02) 5136 1143.',
  },
  {
    question: 'Is Star Kebab House Gungahlin 100% Halal certified?',
    answer:
      'Yes. All meats at Star Kebab House Gungahlin — including charcoal lamb, marinated chicken, beef skewers, Turkish salami, burgers, and Halal Snack Packs (HSP) — are 100% Halal certified, with zero pork or alcohol on premises.',
  },
  {
    question: 'Which Gungahlin and Canberra suburbs do you deliver to?',
    answer:
      'We offer fast local delivery across Gungahlin and surrounding North Canberra suburbs covering postcodes 2911, 2912, 2913, and 2914 — including Gungahlin, Franklin, Harrison, Crace, Mitchell, Palmerston, Amaroo, Bonner, Forde, Ngunnawal, Nicholls, Casey, Moncrieff, Taylor, Throsby, and Jacka.',
  },
  {
    question: 'What is on the Star Kebab House Gungahlin menu?',
    answer:
      'Our full 100% Halal Turkish & charcoal grill menu spans 15 categories: Kebab Rolls, Regular ($18) & Large ($22) Halal Snack Packs (HSP), 14 stone-baked Turkish Pides, 30+ Gourmet Pizzas, handmade Gozleme, Charcoal Mains & Skewers, Lunch Boxes, Turkish Burgers (including Camel Burger), Hot Entrees, Homemade Dips, Group Banquets, Sides, Turkish Bread, Kids Menu, Beverages, and Pistachio/Walnut Baklava.',
  },
  {
    question: 'Can I order direct online for pickup or delivery in Gungahlin?',
    answer:
      'Yes! Order directly at starkebabhouse.com.au for fast pickup on Hibberson Street or local Gungahlin delivery — either ASAP or scheduled up to 7 days in advance — with live order tracking and no third-party app markups.',
  },
  {
    question: 'Do you offer vegetarian, vegan, and group banquet catering in Canberra?',
    answer:
      'Yes. We serve Falafel & Zucchini Kebab Rolls, Spinach & Feta and Potato Gozleme, Vegetarian Pides & Pizzas, Halloumi Pizza, Dolma Vine Leaves, and Homemade Dips — plus 6 Turkish Group Banquets starting from $25 per person for 2 to 6+ guests.',
  },
];

const SCHEMA_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: 'Star Kebab House',
    alternateName: ['Star Kebab', 'Star Kebab House Pizza & Grill'],
    url: SITE_URL,
    inLanguage: 'en-AU',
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

export function buildRestaurantJsonLd(
  store: {
    name: string;
    phone: string;
    email: string;
    address: string;
    heroImageUrl?: string | null;
  },
  openingHours: Array<{ dayOfWeek: number; openTime: string; closeTime: string; isClosed: boolean }>
) {
  return {
    '@context': 'https://schema.org',
    '@type': ['Restaurant', 'FastFoodRestaurant'],
    '@id': `${SITE_URL}/#restaurant`,
    name: store.name || 'Star Kebab House',
    alternateName: 'Star Kebab House — Pizza & Grill',
    url: SITE_URL,
    logo: `${SITE_URL}/images/logo-transparent.png`,
    image: [
      `${SITE_URL}/images/hero-kebab-steak-bg.jpg`,
      `${SITE_URL}${store.heroImageUrl || '/images/hero-grill.jpg'}`,
      `${SITE_URL}/images/kebab-wrap.jpg`,
      `${SITE_URL}/images/hsp-box.jpg`,
      `${SITE_URL}/images/turkish-pizza.jpg`,
      `${SITE_URL}/images/grill-plate.jpg`,
    ],
    description:
      'Authentic 100% Halal Turkish charcoal-grilled kebabs, Halal Snack Packs (HSP), stone-baked Turkish pide, gourmet pizzas, handmade gozleme, charcoal skewers, banquets, and baklava in Gungahlin, Canberra ACT. Order online for fast pickup or local delivery.',
    telephone: store.phone || '+61 2 5136 1143',
    email: store.email || 'info@starkebabhouse.au',
    priceRange: '$$',
    currenciesAccepted: 'AUD',
    paymentAccepted: 'Cash, Credit Card, Debit Card, EFTPOS, PayPal',
    servesCuisine: [
      'Turkish',
      'Middle Eastern',
      'Halal',
      'Kebab',
      'Halal Snack Pack',
      'Turkish Pide',
      'Gourmet Pizza',
      'Gozleme',
      'Charcoal Grill',
    ],
    address: {
      '@type': 'PostalAddress',
      streetAddress: store.address || 'Shop 9, 33 Hibberson Street',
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
    hasMap:
      'https://www.google.com/maps/search/?api=1&query=Shop+9%2C+33+Hibberson+Street%2C+Gungahlin+ACT+2912',
    areaServed: [
      { '@type': 'City', name: 'Gungahlin, ACT' },
      { '@type': 'City', name: 'Canberra, ACT' },
      { '@type': 'PostalAddress', postalCode: '2912', addressRegion: 'ACT', addressCountry: 'AU' },
      { '@type': 'PostalAddress', postalCode: '2913', addressRegion: 'ACT', addressCountry: 'AU' },
      { '@type': 'PostalAddress', postalCode: '2914', addressRegion: 'ACT', addressCountry: 'AU' },
      { '@type': 'PostalAddress', postalCode: '2911', addressRegion: 'ACT', addressCountry: 'AU' },
    ],
    hasMenu: `${SITE_URL}/menu`,
    acceptsReservations: false,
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

export function buildFaqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: STAR_KEBAB_FAQS.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

export function buildMenuJsonLd(categories: PublicMenuCategory[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${SITE_URL}/menu#menu`,
    name: 'Star Kebab House Full Menu',
    description:
      '100% Halal Turkish kebabs, Halal Snack Packs (HSP), Turkish pides, gourmet pizzas, gozleme, charcoal skewers, burgers, banquets, dips, and baklava.',
    url: `${SITE_URL}/menu`,
    inLanguage: 'en-AU',
    hasMenuSection: categories.map((cat) => ({
      '@type': 'MenuSection',
      name: cat.name,
      description: cat.description,
      hasMenuItem: cat.products.map((prod) => {
        const orderable = prod.variants.filter((v) => v.isOrderable);
        const diets: string[] = [];
        if (prod.tags.includes('halal')) diets.push('https://schema.org/HalalDiet');
        if (prod.tags.includes('veg')) diets.push('https://schema.org/VegetarianDiet');

        const offers = prod.variants.map((v) => ({
          '@type': 'Offer',
          name: prod.variants.length > 1 ? `${prod.name} (${v.name})` : prod.name,
          priceCurrency: 'AUD',
          price: (v.priceCents / 100).toFixed(2),
          availability: v.isOrderable
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        }));

        return {
          '@type': 'MenuItem',
          name: prod.name,
          description: prod.description,
          image: prod.imageUrl ? `${SITE_URL}${prod.imageUrl}` : undefined,
          suitableForDiet: diets.length === 1 ? diets[0] : diets.length > 1 ? diets : undefined,
          offers: offers.length === 1 ? offers[0] : offers,
          ...(orderable.length === 0 ? { availability: 'https://schema.org/OutOfStock' } : {}),
        };
      }),
    })),
  };
}
