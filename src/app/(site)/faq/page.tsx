import React from 'react';
import Link from 'next/link';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { FaqAccordion } from '@/components/storefront/MotionPrimitives';
import { buildBreadcrumbJsonLd, buildFaqJsonLd, STAR_KEBAB_FAQS } from '@/lib/seo';

export const metadata = {
  title: 'Frequently Asked Questions — Halal, Delivery, HSP & Catering',
  description:
    'Answers to 18 common questions about 100% Halal certification, late-night Fri–Sat 2am hours, Gungahlin & Canberra delivery zones, HSP prices, catering, and Star Rewards at Star Kebab House.',
  alternates: { canonical: '/faq' },
  openGraph: {
    title: 'FAQ — Star Kebab House Gungahlin (Halal, Hours, Delivery & Catering)',
    description:
      'Everything you need to know about our 100% Halal Turkish kitchen on Hibberson St, Gungahlin ACT 2912.',
    url: '/faq',
  },
};

const FAQ_CATEGORIES = [
  'Location & Hours',
  'Halal & Dietary',
  'Menu & HSP',
  'Ordering & Delivery',
  'Catering & Rewards',
] as const;

export default function FaqPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'FAQ', path: '/faq' },
  ]);
  const faqJsonLd = buildFaqJsonLd(STAR_KEBAB_FAQS);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="rounded-3xl bg-char px-6 py-8 sm:px-10 text-cream space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
          <HelpCircle className="h-3.5 w-3.5" /> Good To Know · {STAR_KEBAB_FAQS.length} Answers
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-none">
          Frequently Asked <span className="text-saffron">Questions</span>
        </h1>
        <p className="text-sm text-cream/80 max-w-xl">
          Direct answers about our 100% Halal kitchen on Hibberson Street, late-night Fri–Sat 2am
          trading, Gungahlin &amp; North Canberra delivery, group catering, and direct online
          ordering.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          {FAQ_CATEGORIES.map((cat) => (
            <a
              key={cat}
              href={`#${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              className="rounded-full border border-cream/20 bg-cream/5 px-3 py-1 text-xs font-semibold text-cream/85 hover:border-saffron hover:text-saffron transition"
            >
              {cat}
            </a>
          ))}
        </div>
      </div>

      <div className="space-y-10">
        {FAQ_CATEGORIES.map((category) => {
          const items = STAR_KEBAB_FAQS.filter((f) => f.category === category);
          if (items.length === 0) return null;
          const anchorId = category.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          return (
            <section key={category} id={anchorId} className="scroll-mt-24 space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char">
                {category}
              </h2>
              <FaqAccordion items={items} />
            </section>
          );
        })}
      </div>

      <div className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase text-char">
            Still Have a Question?
          </h2>
          <p className="text-sm text-smoke">
            Reach our Gungahlin team directly for allergens, custom catering, or order help.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/delivery"
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border-warm px-5 py-3 text-sm font-bold text-char hover:border-ember hover:text-ember transition"
          >
            Delivery Suburbs
          </Link>
          <Link
            href="/contact"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
          >
            Contact Us <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
