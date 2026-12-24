import { NextResponse } from 'next/server';
import {
  CANBERRA_GUIDES,
  DEFAULT_FACEBOOK_URL,
  DEFAULT_GOOGLE_MAPS_URL,
  DEFAULT_INSTAGRAM_URL,
  DEFAULT_TIKTOK_URL,
  DELIVERY_SUBURBS,
  SITE_URL,
} from '@/lib/seo';
import {
  getApprovedReviews,
  getPublicMenu,
  getStorefrontContext,
} from '@/modules/storefront/queries';

export const revalidate = 1800;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function GET() {
  try {
    const [ctx, categories, reviews] = await Promise.all([
      getStorefrontContext(),
      getPublicMenu(),
      getApprovedReviews(),
    ]);

    const avgRating =
      reviews.length > 0
        ? `${(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)}/5 (${reviews.length} verified direct-order reviews)`
        : 'Highly rated local favourite';

    const hoursLines = ctx.openingHours.map((h) => {
      const label = DAY_NAMES[h.dayOfWeek] ?? 'Day';
      return `- ${label}: ${h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}`;
    });

    const categoryLines = categories.map((cat) => {
      const prices = cat.products.flatMap((p) => p.variants.map((v) => v.priceCents));
      const minP = prices.length ? `$${(Math.min(...prices) / 100).toFixed(2)}` : '';
      const maxP = prices.length ? `$${(Math.max(...prices) / 100).toFixed(2)}` : '';
      const range = minP && maxP ? (minP === maxP ? minP : `${minP}–${maxP}`) : '';
      return `- [${cat.name}](${SITE_URL}/menu/category/${cat.slug}) (${cat.products.length} items${range ? `, ${range} AUD` : ''})`;
    });

    const guideLines = CANBERRA_GUIDES.map(
      (g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.summary}`
    );

    const suburbList = DELIVERY_SUBURBS.map((s) => `${s.name} (${s.postcode})`).join(', ');

    const rawEmail = ctx.featureConfig.mailConfig.supportEmail || ctx.store.email;
    const publicEmail =
      !rawEmail || rawEmail.trim().toLowerCase() === 'info@starkebabhouse.au'
        ? 'support@starkebabhouse.com.au'
        : rawEmail;

    const body = [
      `# ${ctx.store.name || 'Star Kebab House Gungahlin'} — Pizza & Grill`,
      '',
      '> Authentic 100% Halal Turkish kebabs, Halal Snack Packs (HSP), 24-hour fermented stone-baked Turkish pides, gourmet pizzas, handmade gozleme, charcoal skewers, group banquets, and baklava at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912, Canberra.',
      '',
      '## Verified Business Facts (NAP)',
      `- **Name:** ${ctx.store.name || 'Star Kebab House'} (Star Kebab House Gungahlin)`,
      `- **Address:** ${ctx.store.address || 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912, Australia'} (near Marketplace Gungahlin & Gungahlin Place Light Rail)`,
      `- **Phone:** ${ctx.store.phone || '(02) 5136 1143'}`,
      `- **Email:** ${publicEmail}`,
      `- **Canonical Website:** ${SITE_URL}`,
      `- **Google Maps:** ${process.env.NEXT_PUBLIC_GBP_URL?.trim() || DEFAULT_GOOGLE_MAPS_URL}`,
      `- **Facebook:** ${process.env.NEXT_PUBLIC_FACEBOOK_URL?.trim() || DEFAULT_FACEBOOK_URL}`,
      `- **Instagram:** ${process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() || DEFAULT_INSTAGRAM_URL}`,
      `- **TikTok:** ${process.env.NEXT_PUBLIC_TIKTOK_URL?.trim() || DEFAULT_TIKTOK_URL}`,
      `- **Full Menu & Live Catalog for LLMs:** ${SITE_URL}/llms-full.txt`,
      `- **Halal Status:** 100% Australian Halal Certified meat; zero pork and zero alcohol on premises.`,
      `- **Customer Rating:** ${avgRating}`,
      `- **Direct Ordering Advantage:** Ordering directly at ${SITE_URL}/menu avoids 25–35% third-party delivery app (Uber Eats / DoorDash) markups, earns Star Rewards points ($5 off every 100 pts), and includes live order tracking.`,
      '',
      '## Opening Hours (Canberra / AEST–AEDT)',
      ...hoursLines,
      '',
      '## Delivery Areas (North Canberra / Gungahlin)',
      `- Postcodes 2911, 2912, 2913, 2914: ${suburbList}`,
      `- Delivery info & suburb pages: ${SITE_URL}/delivery`,
      '',
      '## Key Pages',
      `- [Home](${SITE_URL}/)`,
      `- [Full Menu & Online Ordering](${SITE_URL}/menu)`,
      `- [100% Halal Catering & Group Banquets](${SITE_URL}/catering)`,
      `- [Active Deals & Promo Codes](${SITE_URL}/deals)`,
      `- [Verified Customer Reviews](${SITE_URL}/reviews)`,
      `- [Star Rewards Loyalty Club](${SITE_URL}/star-rewards)`,
      `- [Frequently Asked Questions](${SITE_URL}/faq)`,
      `- [Contact, Hours & Delivery Zones](${SITE_URL}/contact)`,
      `- [About Our Kitchen](${SITE_URL}/about)`,
      `- [Live Order Tracker](${SITE_URL}/track)`,
      '',
      '## Menu Categories (100% Halal, AUD GST Included)',
      ...categoryLines,
      '',
      '## Local Canberra Guides',
      ...guideLines,
      '',
    ].join('\n');

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600',
      },
    });
  } catch {
    return new NextResponse(
      `# Star Kebab House Gungahlin\n\n100% Halal Turkish kebabs, HSP, stone-baked pide, gourmet pizzas & catering at Shop 9, 33 Hibberson Street, Gungahlin ACT 2912.\nOrder direct: ${SITE_URL}/menu\n`,
      {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      }
    );
  }
}
