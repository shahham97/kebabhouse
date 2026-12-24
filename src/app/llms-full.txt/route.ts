import { NextResponse } from 'next/server';
import { DELIVERY_SUBURBS, SITE_URL, STAR_KEBAB_FAQS } from '@/lib/seo';
import {
  getActiveDeals,
  getPublicMenu,
  getStorefrontContext,
} from '@/modules/storefront/queries';

export const revalidate = 1800;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function GET() {
  try {
    const [ctx, categories, deals] = await Promise.all([
      getStorefrontContext(),
      getPublicMenu(),
      getActiveDeals(),
    ]);

    const lines: string[] = [
      `# ${ctx.store.name || 'Star Kebab House Gungahlin'} — Complete Live Menu, Delivery & FAQ Reference`,
      '',
      `Canonical URL: ${SITE_URL}`,
      `Address: ${ctx.store.address || 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912, Australia'}`,
      `Phone: ${ctx.store.phone || '(02) 5136 1143'}`,
      `Halal Certification: 100% Halal Certified Australian meats. Zero pork or alcohol on premises.`,
      '',
      '## Opening Hours',
      ...ctx.openingHours.map(
        (h) =>
          `- ${DAY_NAMES[h.dayOfWeek] ?? 'Day'}: ${h.isClosed ? 'Closed' : `${h.openTime} – ${h.closeTime}`}`
      ),
      '',
      '## Delivery Zones & Fees (AUD)',
      ...ctx.deliveryZones.map(
        (z) =>
          `- ${z.name} (Postcodes: ${z.postcodes}): Fee $${(z.feeCents / 100).toFixed(2)}, Min Order $${(z.minOrderCents / 100).toFixed(2)}, Est. ${z.travelMinutes} mins`
      ),
      '',
      '## Suburb Delivery Pages',
      ...DELIVERY_SUBURBS.map(
        (s) => `- ${s.name} ACT ${s.postcode}: ${SITE_URL}/delivery/${s.slug} (${s.driveMinutes})`
      ),
      '',
    ];

    if (deals.length > 0) {
      lines.push('## Active Combo Deals (AUD GST Included)');
      for (const d of deals) {
        lines.push(`- **${d.name}** ($${(d.priceCents / 100).toFixed(2)}) — ${d.description}`);
      }
      lines.push('');
    }

    lines.push('## Complete Live Menu (AUD GST Included)');
    for (const cat of categories) {
      lines.push('');
      lines.push(`### ${cat.name} (${SITE_URL}/menu/category/${cat.slug})`);
      if (cat.description) lines.push(cat.description);
      for (const prod of cat.products) {
        const variantStr = prod.variants
          .map(
            (v) =>
              `${v.name}: $${(v.priceCents / 100).toFixed(2)}${v.isOrderable ? '' : ' [Unavailable]'}`
          )
          .join(' | ');
        const dietTags = prod.tags.length > 0 ? ` [${prod.tags.join(', ')}]` : '';
        lines.push(
          `- **${prod.name}**${dietTags} — ${variantStr}. ${prod.description || ''} (${SITE_URL}/menu/${prod.slug})`
        );
      }
    }

    lines.push('');
    lines.push('## Catering Packages (6 to 250+ Guests, Canberra & Gungahlin)');
    lines.push(`- Office Lunch Platter: $22/person (min. 10 guests) — ${SITE_URL}/catering`);
    lines.push(`- Turkish Group Banquet: $28/person (min. 6 guests) — ${SITE_URL}/catering`);
    lines.push(`- Corporate & Event Feast: $35/person (min. 15 guests) — ${SITE_URL}/catering`);
    lines.push(`- Custom Large Events (30–250+ guests): Tailored quote with ABN GST tax invoice — ${SITE_URL}/catering`);

    lines.push('');
    lines.push('## Frequently Asked Questions');
    for (const faq of STAR_KEBAB_FAQS) {
      lines.push(`- **Q: ${faq.question}**`);
      lines.push(`  A: ${faq.answer}`);
    }

    return new NextResponse(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600',
      },
    });
  } catch {
    return new NextResponse(`Star Kebab House Gungahlin — ${SITE_URL}/menu\n`, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
