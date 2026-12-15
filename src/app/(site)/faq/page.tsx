import React from 'react';
import Link from 'next/link';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { FaqAccordion } from '@/components/storefront/MotionPrimitives';
import { buildBreadcrumbJsonLd, buildFaqJsonLd, STAR_KEBAB_FAQS } from '@/lib/seo';

export const metadata = {
  title: 'Frequently Asked Questions — Star Kebab House Gungahlin',
  description:
    'Answers to common questions about 100% Halal certification, opening hours, Gungahlin & Canberra delivery zones, catering, and online ordering at Star Kebab House.',
  alternates: { canonical: '/faq' },
};

export default function FaqPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'FAQ', path: '/faq' },
  ]);
  const faqJsonLd = buildFaqJsonLd();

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

      <div className="rounded-3xl bg-char px-6 py-8 sm:px-10 text-cream space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
          <HelpCircle className="h-3.5 w-3.5" /> Good To Know
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-none">
          Frequently Asked <span className="text-saffron">Questions</span>
        </h1>
        <p className="text-sm text-cream/80 max-w-xl">
          Everything you need to know about our 100% Halal kitchen, delivery zones across Gungahlin
          and North Canberra, group catering, and direct online orders.
        </p>
      </div>

      <FaqAccordion items={STAR_KEBAB_FAQS} />

      <div className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase text-char">
            Still Have a Question?
          </h2>
          <p className="text-sm text-smoke">
            Reach our Gungahlin team directly for allergens, custom catering, or order help.
          </p>
        </div>
        <Link
          href="/contact"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition"
        >
          Contact Us <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
