import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  UtensilsCrossed,
  Users,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Phone,
  ArrowRight,
  Flame,
  CalendarCheck,
} from 'lucide-react';
import { getPublicMenu, getStorefrontContext } from '@/modules/storefront/queries';
import { formatAUD } from '@/lib/money';
import { buildBreadcrumbJsonLd, buildCateringServiceJsonLd } from '@/lib/seo';
import { ContactInquiryForm } from '@/components/storefront/ContactInquiryForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Halal Catering & Group Banquets in Gungahlin, Canberra ACT',
  description:
    '100% Halal Turkish catering, corporate lunch platters, family feasts, and group banquets in Gungahlin and Canberra. Transparent per-person packages freshly grilled to order.',
  alternates: { canonical: '/catering' },
  openGraph: {
    title: '100% Halal Turkish Catering & Banquets — Canberra & Gungahlin',
    description:
      'Corporate lunch platters from $22/pp, Turkish group banquets from $28/pp, and full event feasts for 6–250+ guests with ABN GST invoices.',
    url: '/catering',
    images: [{ url: '/images/grill-plate.jpg', width: 1200, height: 630, alt: 'Star Kebab House Halal Turkish catering platters' }],
  },
};

const CATERING_PACKAGES = [
  {
    name: 'Office Lunch Platter',
    badge: 'Popular For Teams',
    price: '$22',
    unit: 'per person',
    minGuests: 'Min. 10 guests',
    description:
      'Ideal for Gungahlin & Canberra workplace lunches, training days, and client meetings.',
    features: [
      'Assorted freshly carved Lamb, Chicken & Falafel kebab wraps (cut in halves)',
      'Crispy seasoned chips trays with house garlic toum & chilli sauces',
      'Fresh garden tabbouleh & Mediterranean salad bowls',
      'Selection of chilled soft drinks & bottled water',
    ],
    featured: false,
  },
  {
    name: 'Turkish Group Banquet',
    badge: 'Best Value',
    price: '$28',
    unit: 'per person',
    minGuests: 'Min. 6 guests',
    description:
      'Our signature multi-course Turkish feast — generously portioned for families and celebrations.',
    features: [
      'Warm stone-baked Turkish bread with trio of house-made dips (hummus, baba ganoush, cacik)',
      'Mixed charcoal-style lamb, chicken shish & Adana skewers',
      'Fragrant Turkish pilaf rice & crisp Fattoush salad',
      'Assorted stone-baked Turkish pide slices',
      'House pistachio baklava platter to finish',
    ],
    featured: true,
  },
  {
    name: 'Corporate & Event Feast',
    badge: 'Full Spread',
    price: '$35',
    unit: 'per person',
    minGuests: 'Min. 15 guests',
    description:
      'A complete hot-buffet Turkish spread designed for weddings, Eid gatherings, and milestone events.',
    features: [
      'Mezze starter spread: handmade dips, sigara borek, falafel & warm pide bread',
      'Carved doner meat trays (Lamb & Chicken) + full mixed grill skewer selection',
      'Loaded HSP / seasoned chips & saffron butter rice trays',
      'Fresh salads, pickled turnips & all signature house sauces',
      'Baklava & Turkish delight dessert trays + eco servingware',
    ],
    featured: false,
  },
  {
    name: 'Custom Large Events',
    badge: '30 – 250+ Guests',
    price: 'Custom',
    unit: 'tailored quote',
    minGuests: 'Flexible menu',
    description:
      'Community events, university functions, sporting clubs, and multi-day conferences across ACT.',
    features: [
      'Dedicated menu planning with vegetarian, vegan & gluten-conscious trays',
      'Scheduled hot delivery or coordinated multi-tray pickup',
      'Tax invoice with ABN for government & corporate procurement',
      'Dedicated kitchen preparation slot so every tray arrives piping hot',
    ],
    featured: false,
  },
];

export default async function CateringPage() {
  const [ctx, menu] = await Promise.all([getStorefrontContext(), getPublicMenu()]);
  const supportEmail = ctx.featureConfig.mailConfig.supportEmail;

  const banquetProducts = menu
    .filter(
      (cat) =>
        cat.slug.includes('banquet') ||
        cat.slug.includes('catering') ||
        cat.name.toLowerCase().includes('banquet') ||
        cat.name.toLowerCase().includes('catering')
    )
    .flatMap((cat) => cat.products)
    .slice(0, 6);

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Catering & Banquets', path: '/catering' },
  ]);

  const cateringServiceJsonLd = buildCateringServiceJsonLd(CATERING_PACKAGES);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-14 space-y-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(cateringServiceJsonLd) }}
      />

      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-char text-cream shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
              <UtensilsCrossed className="h-3.5 w-3.5" /> 100% Halal Catering · Gungahlin &amp; Canberra
            </span>
            <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-[0.95]">
              Authentic Turkish <span className="text-saffron">Catering &amp; Banquets</span>
            </h1>
            <p className="text-sm sm:text-base text-cream/80 leading-relaxed max-w-xl">
              From office lunches in Gungahlin and Canberra CBD to family celebrations, Eid
              gatherings, and large community events — every tray is grilled fresh to order with
              100% Australian Halal meats, stone-baked bread, and house-made dips.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#catering-enquiry"
                className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3.5 font-display text-lg font-extrabold uppercase tracking-wide text-cream hover:bg-ember-dark transition"
              >
                Request Catering Quote <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={`tel:${ctx.store.phone.replace(/[^0-9+]/g, '')}`}
                className="inline-flex items-center gap-2 rounded-full border border-cream/25 px-5 py-3.5 text-sm font-bold text-cream hover:border-saffron hover:text-saffron transition"
              >
                <Phone className="h-4 w-4 text-saffron" /> Call {ctx.store.phone}
              </a>
            </div>
          </div>

          <div className="relative h-64 sm:h-80 lg:h-full lg:min-h-[380px] lg:col-span-5">
            <Image
              src="/images/grill-plate.jpg"
              alt="Star Kebab House Turkish catering feast and mixed grill platters"
              fill
              priority
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 42vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-char via-char/25 to-transparent" />
          </div>
        </div>
      </section>

      {/* Why Cater With Us Strip */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-warm bg-white p-6 space-y-2 shadow-xs">
          <ShieldCheck className="h-7 w-7 text-herb" />
          <h2 className="font-display text-2xl font-bold uppercase text-char">
            100% Halal &amp; Dietary Ready
          </h2>
          <p className="text-sm text-smoke">
            Strictly Halal-certified meats with zero pork or alcohol on premises. Abundant
            vegetarian, vegan falafel, and gluten-conscious platter options available.
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-6 space-y-2 shadow-xs">
          <Flame className="h-7 w-7 text-ember" />
          <h2 className="font-display text-2xl font-bold uppercase text-char">
            Cooked Fresh For Handover
          </h2>
          <p className="text-sm text-smoke">
            Never pre-cooked hours ahead. We time our grill and stone deck oven to your exact
            pickup or delivery window so trays arrive piping hot.
          </p>
        </div>
        <div className="rounded-2xl border border-border-warm bg-white p-6 space-y-2 shadow-xs">
          <CalendarCheck className="h-7 w-7 text-saffron" />
          <h2 className="font-display text-2xl font-bold uppercase text-char">
            Easy Corporate Invoicing
          </h2>
          <p className="text-sm text-smoke">
            Full Australian GST tax invoices with ABN provided for ACT Government, offices,
            schools, and community organisations.
          </p>
        </div>
      </section>

      {/* Catering Packages & Pricing */}
      <section className="space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">
            Transparent Packages &amp; Pricing
          </p>
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-char">
            Catering Packages
          </h2>
          <p className="text-sm text-smoke">
            Choose a ready-made package below or tailor a custom spread to match your guest count
            and dietary requirements. All prices include GST.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {CATERING_PACKAGES.map((pkg) => (
            <div
              key={pkg.name}
              className={`flex flex-col justify-between rounded-3xl border p-6 shadow-xs transition ${
                pkg.featured
                  ? 'border-ember bg-char text-cream ring-2 ring-saffron/40 shadow-xl'
                  : 'border-border-warm bg-white text-char'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
                      pkg.featured
                        ? 'bg-saffron text-char'
                        : 'bg-ember/10 text-ember'
                    }`}
                  >
                    {pkg.badge}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      pkg.featured ? 'text-cream/70' : 'text-smoke'
                    }`}
                  >
                    {pkg.minGuests}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide">
                    {pkg.name}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span
                      className={`font-mono text-3xl font-extrabold ${
                        pkg.featured ? 'text-saffron' : 'text-ember'
                      }`}
                    >
                      {pkg.price}
                    </span>
                    <span
                      className={`text-xs ${pkg.featured ? 'text-cream/70' : 'text-smoke'}`}
                    >
                      {pkg.unit}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      pkg.featured ? 'text-cream/80' : 'text-smoke'
                    }`}
                  >
                    {pkg.description}
                  </p>
                </div>

                <ul className="space-y-2 border-t pt-4 text-xs border-current/10">
                  {pkg.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          pkg.featured ? 'text-saffron' : 'text-herb'
                        }`}
                      />
                      <span className={pkg.featured ? 'text-cream/90' : 'text-char/85'}>
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="#catering-enquiry"
                className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${
                  pkg.featured
                    ? 'bg-saffron text-char hover:bg-cream'
                    : 'bg-char text-saffron hover:bg-ember hover:text-cream'
                }`}
              >
                Enquire About This Package <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Live Orderable Group Banquets from Menu */}
      {banquetProducts.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-ember">
                <Flame className="h-3.5 w-3.5" /> Order Online Immediately
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
                Ready-To-Order Group Banquets
              </h2>
            </div>
            <Link
              href="/menu?category=banquets"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-ember hover:text-ember-dark"
            >
              Order Banquets Online <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {banquetProducts.map((p) => {
              const firstVar = p.variants[0];
              return (
                <div
                  key={p.id}
                  className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-xl font-extrabold uppercase text-char">
                        {p.name}
                      </h3>
                      {firstVar && (
                        <span className="font-mono text-sm font-extrabold text-ember shrink-0">
                          {formatAUD(firstVar.priceCents)}
                          {p.pricingMode === 'PER_PERSON' ? ' per person' : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-smoke leading-relaxed">{p.description}</p>
                  </div>
                  <Link
                    href="/menu?category=banquets"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cream-deep py-2.5 text-xs font-bold text-char hover:bg-ember hover:text-cream transition"
                  >
                    Customise &amp; Order <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* How It Works */}
      <section className="rounded-3xl border border-border-warm bg-cream-deep/70 p-6 sm:p-9 space-y-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-ember" />
          <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
            How Our Catering Works
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Tell Us Your Event Details',
              desc: 'Share your date, guest count, preferred package, and any dietary requirements via the form below or by phone.',
            },
            {
              step: '02',
              title: 'Confirm Menu & Timing',
              desc: 'Our Gungahlin catering team responds promptly with a tailored quote, tray breakdown, and scheduled handover time.',
            },
            {
              step: '03',
              title: 'Freshly Grilled & Delivered',
              desc: 'We prepare everything fresh off the spit and stone oven right before pickup or local Canberra delivery.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl border border-border-warm bg-white p-5 space-y-2">
              <span className="font-mono text-xs font-extrabold text-ember">STEP {item.step}</span>
              <h3 className="font-display text-xl font-bold uppercase text-char">{item.title}</h3>
              <p className="text-xs leading-relaxed text-smoke">{item.desc}</p>
            </div>
          ))}
        </div>
        <p className="flex items-center gap-2 text-xs text-smoke">
          <Clock className="h-4 w-4 text-ember shrink-0" />
          <span>
            We recommend booking at least <strong>24–48 hours in advance</strong> for groups of 15+.
            Need same-day platters? Call us directly on{' '}
            <a
              href={`tel:${ctx.store.phone.replace(/[^0-9+]/g, '')}`}
              className="font-bold text-ember hover:underline"
            >
              {ctx.store.phone}
            </a>
            .
          </span>
        </p>
      </section>

      {/* Catering Enquiry Form */}
      <div id="catering-enquiry" className="scroll-mt-28">
        <ContactInquiryForm supportEmail={supportEmail} />
      </div>
    </div>
  );
}
