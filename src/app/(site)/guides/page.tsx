import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { BookOpen, ArrowRight, Clock } from 'lucide-react';
import { buildBreadcrumbJsonLd, CANBERRA_GUIDES } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Canberra & Gungahlin Halal Food Guides — HSP, Turkish Pide, Halal Takeaway & Catering',
  description:
    'Local guides from Star Kebab House Gungahlin covering the best Halal Snack Packs (HSP), 7-day halal lunch & dinner takeaway (10am–9pm), stone-baked Turkish pide, and Halal catering in Canberra.',
  alternates: { canonical: '/guides' },
  openGraph: {
    title: 'Canberra & Gungahlin Halal Food Guides | Star Kebab House',
    description:
      'Authoritative local guides to HSPs, stone-baked Turkish pide, 7-day halal takeaway (10am–9pm), and 100% Halal catering in Canberra ACT.',
    url: '/guides',
  },
};

export default function GuidesIndexPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Canberra Food Guides', path: '/guides' },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <section className="rounded-3xl bg-char px-6 py-10 sm:px-10 text-cream space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
          <BookOpen className="h-3.5 w-3.5" /> Local Culinary Guides
        </span>
        <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-none">
          Canberra &amp; Gungahlin <span className="text-saffron">Halal Guides</span>
        </h1>
        <p className="max-w-2xl text-sm sm:text-base text-cream/80">
          Inside our 100% Halal Turkish kitchen on Hibberson Street — guides to ordering the best
          HSP, 7-day halal lunch &amp; dinner takeaway (10am–9pm), stone-baked pide craft, and group catering across
          Canberra ACT.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {CANBERRA_GUIDES.map((guide) => (
          <article
            key={guide.slug}
            className="flex flex-col overflow-hidden rounded-3xl border border-border-warm bg-white shadow-xs hover:shadow-md transition"
          >
            <Link
              href={`/guides/${guide.slug}`}
              className="relative block h-56 w-full bg-char overflow-hidden group"
            >
              <Image
                src={guide.heroImage}
                alt={guide.heroAlt}
                fill
                className="object-cover transition duration-500 group-hover:scale-105"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-char/75 via-transparent to-transparent" />
              <span className="absolute left-4 top-4 rounded-full bg-saffron px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-char">
                {guide.eyebrow}
              </span>
            </Link>
            <div className="flex flex-1 flex-col p-6 space-y-3">
              <div className="flex items-center gap-3 text-xs text-smoke">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-ember" /> {guide.readingTime}
                </span>
                <span>Updated {guide.updatedAt}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char leading-tight">
                <Link href={`/guides/${guide.slug}`} className="hover:text-ember transition">
                  {guide.title}
                </Link>
              </h2>
              <p className="text-sm text-smoke leading-relaxed flex-1">{guide.summary}</p>
              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:underline pt-1"
              >
                Read Guide <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
