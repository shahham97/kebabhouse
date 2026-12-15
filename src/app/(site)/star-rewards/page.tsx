import React from 'react';
import Link from 'next/link';
import { Award, Flame, Gift, MailCheck, ArrowRight, Sparkles } from 'lucide-react';
import { StarRewardsSignupForm } from '@/components/storefront/StarRewardsSignupForm';
import { buildBreadcrumbJsonLd } from '@/lib/seo';

export const metadata = {
  title: 'Star Rewards Club — Earn Points on Every Kebab & HSP',
  description:
    'Join the Star Kebab House Star Rewards Club with just your email address. Earn 1 Star Point per $1 spent on direct online orders in Gungahlin, Canberra ACT.',
  alternates: { canonical: '/star-rewards' },
};

const TIERS = [
  {
    name: 'Bronze Star',
    range: '0 – 199 pts',
    perks: ['1 Star Point for every $1 spent', 'Exclusive email promo codes', 'Early access to weekend house deals'],
  },
  {
    name: 'Silver Star',
    range: '200 – 499 pts',
    perks: ['Everything in Bronze', '$5 reward unlocked every 100 points', 'Priority seasonal & banquet offers'],
  },
  {
    name: 'Gold Star',
    range: '500+ pts',
    perks: ['Everything in Silver', 'VIP member-only late-night drops', 'Complimentary surprise treats on milestones'],
  },
];

export default function StarRewardsPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Star Rewards', path: '/star-rewards' },
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Hero */}
      <section className="rounded-3xl bg-char px-6 py-10 sm:px-10 sm:py-12 text-cream relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(244,166,42,0.22) 0%, rgba(244,166,42,0) 70%)',
          }}
        />
        <div className="relative max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
            <Award className="h-3.5 w-3.5" /> Star Rewards Club
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-wide leading-none">
            Earn Rewards With <span className="text-saffron">Just Your Email</span>
          </h1>
          <p className="text-sm sm:text-base text-cream/80 leading-relaxed">
            No passwords, no apps, no hassle. Subscribe with your email address and every direct
            online order you place as a guest automatically counts toward your Star Rewards balance
            and tier.
          </p>
        </div>
      </section>

      {/* Main Grid: Signup Form + How it Works */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7">
          <StarRewardsSignupForm />
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-3xl border border-border-warm bg-white p-6 space-y-4 shadow-xs">
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char">
              How It Works
            </h2>
            <ul className="space-y-4 text-sm text-smoke">
              <li className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ember/10 text-ember">
                  <MailCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-bold text-char">1. Subscribe Once by Email</p>
                  <p className="text-xs mt-0.5">
                    Enter your email address — even orders you already placed with that email are
                    automatically associated.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-saffron/20 text-char">
                  <Flame className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-bold text-char">2. Order as a Guest Anytime</p>
                  <p className="text-xs mt-0.5">
                    Use the same email at checkout. Earn 1 Star Point for every $1 spent on direct
                    pickup or delivery orders.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-herb/15 text-herb">
                  <Gift className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-bold text-char">3. Unlock Rewards &amp; Member Drops</p>
                  <p className="text-xs mt-0.5">
                    Every 100 points unlocks $5 value, plus exclusive subscriber-only promo codes
                    delivered to your inbox.
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-char p-6 text-cream space-y-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-saffron">
              <Sparkles className="h-3.5 w-3.5" /> Ready to Eat?
            </p>
            <p className="text-sm text-cream/80">
              Place your order as a guest in seconds — no account creation needed.
            </p>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 rounded-full bg-ember px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-cream hover:bg-ember-dark transition"
            >
              Browse Full Menu <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Tiers */}
      <section className="space-y-5">
        <div className="text-center space-y-1">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-ember">Rewards Tiers</p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
            Climb The Star Tiers
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.name}
              className="rounded-3xl border border-border-warm bg-white p-6 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-extrabold uppercase text-char">
                  {tier.name}
                </h3>
                <span className="rounded-full bg-cream-deep px-3 py-1 font-mono text-xs font-bold text-ember">
                  {tier.range}
                </span>
              </div>
              <ul className="space-y-2 text-xs text-smoke">
                {tier.perks.map((perk) => (
                  <li key={perk} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
