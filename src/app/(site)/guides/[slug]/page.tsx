import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ChevronLeft, ArrowRight, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildGuideArticleJsonLd,
  CANBERRA_GUIDES,
} from '@/lib/seo';
import { getCanberraGuideBySlug } from '@/lib/seo-data';

export async function generateStaticParams() {
  return CANBERRA_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getCanberraGuideBySlug(slug);
  if (!guide) {
    return { title: 'Guide Not Found', robots: { index: false, follow: false } };
  }

  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      type: 'article',
      title: `${guide.metaTitle} | Star Kebab House Gungahlin`,
      description: guide.metaDescription,
      url: `/guides/${guide.slug}`,
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
      images: [{ url: guide.heroImage, width: 1200, height: 630, alt: guide.heroAlt }],
    },
  };
}

export default async function CanberraGuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getCanberraGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const otherGuides = CANBERRA_GUIDES.filter((g) => g.slug !== guide.slug);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Guides', path: '/guides' },
    { name: guide.eyebrow, path: `/guides/${guide.slug}` },
  ]);
  const articleJsonLd = buildGuideArticleJsonLd(guide);
  const faqJsonLd = buildFaqJsonLd(guide.faqs);

  return (
    <article className="mx-auto max-w-4xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="space-y-4">
        <Link
          href="/guides"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ember hover:underline"
        >
          <ChevronLeft className="h-4 w-4" /> All Canberra Food Guides
        </Link>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-widest text-ember">
            <span>{guide.eyebrow}</span>
            <span className="text-smoke font-normal normal-case inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {guide.readingTime} · Updated {guide.updatedAt}
            </span>
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide text-char leading-[0.95]">
            {guide.title}
          </h1>
          <p className="text-base text-smoke leading-relaxed">{guide.summary}</p>
        </div>

        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-3xl border border-border-warm bg-char shadow-md">
          <Image
            src={guide.heroImage}
            alt={guide.heroAlt}
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 896px"
          />
        </div>
      </div>

      {/* AEO Direct Answer Box */}
      <section className="rounded-3xl border-2 border-saffron/60 bg-cream-deep p-6 space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-ember">
          <Sparkles className="h-3.5 w-3.5" /> Quick Answer
        </p>
        <p className="text-sm sm:text-base font-medium leading-relaxed text-char">
          {guide.quickAnswer}
        </p>
      </section>

      {/* Body Sections */}
      <div className="space-y-8">
        {guide.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
              {section.heading}
            </h2>
            {section.body.map((p, idx) => (
              <p key={idx} className="text-sm sm:text-base leading-relaxed text-smoke">
                {p}
              </p>
            ))}
            {section.bullets && (
              <ul className="space-y-2 pt-1">
                {section.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm text-char">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-herb mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Guide FAQs */}
      {guide.faqs.length > 0 && (
        <section className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-char">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            {guide.faqs.map((f) => (
              <div key={f.question} className="border-b border-border-warm/70 pb-4 last:border-0 last:pb-0">
                <h3 className="font-display text-xl font-bold uppercase text-char">{f.question}</h3>
                <p className="mt-1 text-sm leading-relaxed text-smoke">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <section className="rounded-3xl bg-char p-6 sm:p-8 text-cream flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-saffron">
            Shop 9, 33 Hibberson St, Gungahlin ACT 2912
          </p>
          <p className="font-display text-2xl sm:text-3xl font-extrabold uppercase">
            Ready to Order Fresh Off The Spit?
          </p>
        </div>
        <Link
          href={guide.ctaHref}
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-ember px-6 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream hover:bg-ember-dark transition"
        >
          {guide.ctaLabel} <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {/* Related Guides */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-extrabold uppercase text-char">
          More Canberra Halal Guides
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {otherGuides.map((g) => (
            <Link
              key={g.slug}
              href={`/guides/${g.slug}`}
              className="rounded-2xl border border-border-warm bg-white p-4 hover:border-ember transition space-y-1"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-ember">{g.eyebrow}</p>
              <p className="font-display text-lg font-bold uppercase text-char leading-snug">
                {g.title}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
