import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import {
  MapPin,
  Truck,
  Clock,
  ShieldCheck,
  ArrowRight,
  ChevronLeft,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { getBestSellers, getStorefrontContext } from '@/modules/storefront/queries';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildSuburbDeliveryJsonLd,
  DELIVERY_SUBURBS,
} from '@/lib/seo';
import { getDeliverySuburbBySlug } from '@/lib/seo-data';

export const dynamic = 'force-dynamic';

export async function generateStaticParams() {
  return DELIVERY_SUBURBS.map((s) => ({ suburb: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ suburb: string }>;
}): Promise<Metadata> {
  const { suburb: slug } = await params;
  const suburb = getDeliverySuburbBySlug(slug);
  if (!suburb) {
    return { title: 'Delivery Area Not Found', robots: { index: false, follow: false } };
  }

  const title = `100% Halal Kebab, HSP & Turkish Pide Delivery to ${suburb.name} ACT ${suburb.postcode}`;
  const description = `Order 100% Halal kebabs, Regular & Large HSPs, stone-baked Turkish pides, gozleme & gourmet pizzas delivered hot to ${suburb.name} ACT ${suburb.postcode} (${suburb.driveMinutes}) from Star Kebab House Gungahlin. Zero app markups.`;

  return {
    title,
    description,
    alternates: { canonical: `/delivery/${suburb.slug}` },
    openGraph: {
      title: `${title} | Star Kebab House`,
      description,
      url: `/delivery/${suburb.slug}`,
      images: [
        {
          url: '/images/hsp-box.jpg',
          width: 1200,
          height: 630,
          alt: `100% Halal Kebab and HSP delivery to ${suburb.name} ACT ${suburb.postcode}`,
        },
      ],
    },
  };
}

export default async function SuburbDeliveryPage({
  params,
}: {
  params: Promise<{ suburb: string }>;
}) {
  const { suburb: slug } = await params;
  const suburb = getDeliverySuburbBySlug(slug);
  if (!suburb) {
    notFound();
  }

  const [ctx, bestSellers] = await Promise.all([getStorefrontContext(), getBestSellers()]);
  const matchedZone = ctx.deliveryZones.find((z) =>
    z.postcodes
      .split(/[,\s]+/)
      .map((p) => p.trim())
      .includes(suburb.postcode)
  );

  const suburbFaqs = [
    {
      question: `Does Star Kebab House deliver to ${suburb.name} ACT ${suburb.postcode}?`,
      answer: `Yes! We deliver 100% Halal kebabs, Halal Snack Packs (HSP), stone-baked Turkish pides, gozleme, and gourmet pizzas directly to ${suburb.name} ACT ${suburb.postcode} from our Hibberson Street kitchen (${suburb.distanceKm} away, estimated ${suburb.driveMinutes}).`,
    },
    {
      question: `How much is delivery to ${suburb.name} (${suburb.postcode})?`,
      answer: matchedZone
        ? `Direct delivery to ${suburb.name} (${suburb.postcode}) is ${formatAUD(matchedZone.feeCents)} with a minimum order of ${formatAUD(matchedZone.minOrderCents)}. Ordering direct avoids third-party Uber Eats & DoorDash menu markups.`
        : `Order directly at starkebabhouse.com.au/menu for transparent local delivery fees to ${suburb.name} (${suburb.postcode}) with no third-party app markups.`,
    },
    {
      question: `Can I order late-night kebabs or HSP in ${suburb.name} on weekends?`,
      answer: `Yes — Star Kebab House Gungahlin stays open until 2:00am every Friday and Saturday night, serving freshly grilled kebabs, loaded HSPs, and hot Turkish pide for pickup or delivery to ${suburb.name}.`,
    },
  ];

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Delivery Areas', path: '/delivery' },
    { name: `${suburb.name} ${suburb.postcode}`, path: `/delivery/${suburb.slug}` },
  ]);
  const serviceJsonLd = buildSuburbDeliveryJsonLd(
    suburb,
    matchedZone?.feeCents,
    matchedZone?.minOrderCents
  );
  const faqJsonLd = buildFaqJsonLd(suburbFaqs);

  const nearbySuburbs = suburb.nearbySlugs
    .map((s) => getDeliverySuburbBySlug(s))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="space-y-4">
        <Link
          href="/delivery"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ember hover:underline"
        >
          <ChevronLeft className="h-4 w-4" /> All Gungahlin Delivery Suburbs
        </Link>

        {/* Suburb Hero */}
        <section className="rounded-3xl bg-char px-6 py-10 sm:px-10 text-cream space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
              <MapPin className="h-3.5 w-3.5" /> {suburb.name}, ACT {suburb.postcode}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cream/20 px-3 py-1 text-xs font-semibold text-cream/85">
              <Truck className="h-3.5 w-3.5 text-saffron" /> Est. {suburb.driveMinutes}
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-[0.95]">
            100% Halal Kebab &amp; HSP Delivery in{' '}
            <span className="text-saffron">{suburb.name}</span>
          </h1>

          <p className="max-w-3xl text-sm sm:text-base text-cream/85 leading-relaxed">
            {suburb.localIntro}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/menu?mode=delivery"
              className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream hover:bg-ember-dark transition"
            >
              Order Delivery to {suburb.name} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-full border border-saffron/60 px-6 py-3.5 font-display text-lg font-bold uppercase tracking-wide text-saffron hover:bg-saffron hover:text-char transition"
            >
              Order Pickup (Hibberson St)
            </Link>
          </div>
        </section>
      </div>

      {/* Key Local Facts Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-ember">Delivery Area</p>
          <p className="font-display text-2xl font-extrabold text-char">
            {suburb.name} {suburb.postcode}
          </p>
          <p className="text-xs text-smoke">Near {suburb.landmark}</p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-ember">
            Delivery Fee &amp; Min
          </p>
          <p className="font-mono text-2xl font-extrabold text-char">
            {matchedZone ? formatAUD(matchedZone.feeCents) : 'Direct Flat Rate'}
          </p>
          <p className="text-xs text-smoke">
            {matchedZone
              ? `Min order ${formatAUD(matchedZone.minOrderCents)} · ~${matchedZone.travelMinutes} min`
              : `${suburb.distanceKm} from Hibberson St`}
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-herb">Certification</p>
          <p className="font-display text-2xl font-extrabold text-char flex items-center gap-1.5">
            <ShieldCheck className="h-5 w-5 text-herb" /> 100% Halal
          </p>
          <p className="text-xs text-smoke">Zero pork or alcohol on premises</p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-ember">Late Night</p>
          <p className="font-display text-2xl font-extrabold text-char flex items-center gap-1.5">
            <Clock className="h-5 w-5 text-ember" /> Fri–Sat 2:00am
          </p>
          <p className="text-xs text-smoke">Fresh off the spit 7 days a week</p>
        </div>
      </section>

      {/* Why Order Direct vs Apps */}
      <section className="rounded-3xl border border-border-warm bg-cream-deep p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
          Why {suburb.name} Locals Order Direct Instead of Delivery Apps
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
          {[
            {
              title: 'True In-Store Menu Prices',
              desc: 'Save 25–35% compared to third-party aggregator markups on every kebab roll, HSP, pide, and family banquet.',
            },
            {
              title: 'Earn Star Rewards Points',
              desc: 'Earn 1 Star Point per $1 spent and unlock $5 off every 100 points — automatically tracked with just your email.',
            },
            {
              title: 'Live Kitchen-to-Door Tracking',
              desc: `Watch your order move from our Hibberson St grill to your ${suburb.name} doorstep in real time.`,
            },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl bg-white border border-border-warm p-5 space-y-1.5">
              <p className="font-bold text-char flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-herb shrink-0" />
                {item.title}
              </p>
              <p className="text-xs text-smoke leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Popular Dishes Delivered to Suburb */}
      {bestSellers.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
                <Flame className="h-3.5 w-3.5" /> Most Ordered in {suburb.name}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
                Popular 100% Halal Dishes
              </h2>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:underline"
            >
              Browse Full Menu <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {bestSellers.slice(0, 4).map((prod) => {
              const price = prod.variants[0]?.priceCents ?? 0;
              const img = prod.imageUrl || '/images/kebab-wrap.jpg';
              return (
                <Link
                  key={prod.id}
                  href={`/menu/${prod.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border-warm bg-white shadow-xs hover:shadow-md transition"
                >
                  <div className="relative aspect-[4/3] w-full bg-char overflow-hidden">
                    <Image
                      src={img}
                      alt={`${prod.name} delivered to ${suburb.name} ACT ${suburb.postcode}`}
                      fill
                      unoptimized={img.startsWith('/api/uploads/')}
                      className="object-cover transition duration-500 group-hover:scale-105"
                      sizes="(max-width: 640px) 100vw, 25vw"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-display text-xl font-extrabold uppercase text-char group-hover:text-ember transition">
                        {prod.name}
                      </h3>
                      <p className="mt-1 text-xs text-smoke line-clamp-2">{prod.description}</p>
                    </div>
                    <p className="font-mono text-sm font-extrabold text-ember">
                      {formatAUD(price)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Suburb FAQs */}
      <section className="space-y-4">
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
          {suburb.name} Delivery FAQs
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {suburbFaqs.map((faq) => (
            <div key={faq.question} className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
              <h3 className="font-display text-lg font-bold uppercase text-char">{faq.question}</h3>
              <p className="text-xs leading-relaxed text-smoke">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Nearby Suburbs Cross-Links */}
      {nearbySuburbs.length > 0 && (
        <section className="rounded-2xl border border-border-warm bg-white p-6 space-y-3">
          <h2 className="font-display text-xl font-extrabold uppercase text-char">
            Also Delivering Nearby
          </h2>
          <div className="flex flex-wrap gap-2">
            {nearbySuburbs.map((near) => (
              <Link
                key={near.slug}
                href={`/delivery/${near.slug}`}
                className="rounded-full border border-border-warm bg-cream px-4 py-1.5 text-xs font-bold text-char hover:border-ember hover:text-ember transition"
              >
                {near.name} ({near.postcode})
              </Link>
            ))}
            <Link
              href="/catering"
              className="rounded-full border border-ember/40 bg-ember/10 px-4 py-1.5 text-xs font-bold text-ember hover:bg-ember hover:text-cream transition"
            >
              Halal Catering in {suburb.name} →
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
