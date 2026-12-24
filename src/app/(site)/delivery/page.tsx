import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Truck, MapPin, Clock, ArrowRight, ShieldCheck } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import { getStorefrontContext } from '@/modules/storefront/queries';
import { buildBreadcrumbJsonLd, DELIVERY_SUBURBS } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Halal Kebab & HSP Delivery Suburbs — Gungahlin & North Canberra (2911–2914)',
  description:
    'Fast direct 100% Halal kebab, HSP, Turkish pide, and gourmet pizza delivery across 16 Gungahlin & North Canberra suburbs (postcodes 2911–2914). Order direct with zero app markups.',
  alternates: { canonical: '/delivery' },
  openGraph: {
    title: 'Gungahlin & North Canberra Halal Delivery Zones | Star Kebab House',
    description:
      'Direct hot delivery to Gungahlin, Franklin, Harrison, Crace, Mitchell, Palmerston, Amaroo, Bonner, Forde, Ngunnawal, Nicholls, Casey, Moncrieff, Taylor, Throsby & Jacka.',
    url: '/delivery',
  },
};

export default async function DeliveryIndexPage() {
  const ctx = await getStorefrontContext();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Delivery Areas', path: '/delivery' },
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <section className="rounded-3xl bg-char px-6 py-10 sm:px-10 text-cream space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
          <Truck className="h-3.5 w-3.5" /> Direct North Canberra Delivery · Postcodes 2911–2914
        </span>
        <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-none">
          Halal Kebab &amp; HSP Delivery <span className="text-saffron">Across Gungahlin</span>
        </h1>
        <p className="max-w-2xl text-sm sm:text-base text-cream/80 leading-relaxed">
          Freshly carved kebabs, loaded Halal Snack Packs, stone-baked Turkish pides, and 30+ Halal
          gourmet pizzas delivered straight from Shop 9, 33 Hibberson Street — with real in-store
          pricing, live tracking, and no third-party app markups.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/menu?mode=delivery"
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-cream hover:bg-ember-dark transition"
          >
            Start Delivery Order <ArrowRight className="h-4 w-4" />
          </Link>
          <span className="inline-flex items-center gap-2 rounded-full border border-cream/20 px-4 py-3 text-xs font-semibold text-cream/85">
            <Clock className="h-4 w-4 text-saffron" /> Open Fri–Sat till 2:00am
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-cream/20 px-4 py-3 text-xs font-semibold text-cream/85">
            <ShieldCheck className="h-4 w-4 text-saffron" /> 100% Halal Certified
          </span>
        </div>
      </section>

      {ctx.deliveryZones.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {ctx.deliveryZones.map((zone) => (
            <div
              key={zone.id}
              className="rounded-2xl border border-border-warm bg-white p-5 space-y-1.5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold uppercase text-char">
                  {zone.name}
                </h2>
                <span className="font-mono text-sm font-extrabold text-ember">
                  {formatAUD(zone.feeCents)}
                </span>
              </div>
              <p className="text-xs text-smoke">
                Postcodes: <span className="font-mono font-semibold">{zone.postcodes}</span>
              </p>
              <p className="text-xs text-smoke">
                Min order {formatAUD(zone.minOrderCents)} · Est. ~{zone.travelMinutes} mins
              </p>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-5">
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
          16 Suburbs We Deliver To
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DELIVERY_SUBURBS.map((suburb) => (
            <Link
              key={suburb.slug}
              href={`/delivery/${suburb.slug}`}
              className="group rounded-2xl border border-border-warm bg-white p-5 shadow-xs transition hover:border-ember hover:shadow-md flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-display text-2xl font-extrabold uppercase text-char group-hover:text-ember transition">
                    <MapPin className="h-4 w-4 text-ember" /> {suburb.name}
                  </span>
                  <span className="rounded-full bg-cream-deep px-2.5 py-0.5 font-mono text-xs font-bold text-smoke">
                    ACT {suburb.postcode}
                  </span>
                </div>
                <p className="text-xs text-smoke">
                  {suburb.distanceKm} from shop · Est. {suburb.driveMinutes}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-ember">
                View {suburb.name} Delivery Info <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
