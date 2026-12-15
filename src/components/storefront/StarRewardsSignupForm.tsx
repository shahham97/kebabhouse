'use client';

import React, { useState, useTransition } from 'react';
import { Award, CheckCircle2, Loader2, Mail, User, Phone, Sparkles } from 'lucide-react';
import { subscribeStarRewardsAction } from '@/modules/storefront/actions';

export function StarRewardsSignupForm() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{
    type: 'ok' | 'err';
    message: string;
    tier?: string;
    points?: number;
    linkedOrders?: number;
  } | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    startTransition(async () => {
      const res = await subscribeStarRewardsAction({
        email,
        name: name.trim() || undefined,
        phone: phone.trim() || undefined,
      });
      if (res.ok) {
        setResult({
          type: 'ok',
          message: res.data.alreadySubscribed
            ? 'You are already subscribed to Star Rewards! Your email is linked to all your orders.'
            : 'Welcome to Star Rewards! Your email is now subscribed and linked to your orders.',
          tier: res.data.tier,
          points: res.data.pointsBalance,
          linkedOrders: res.data.orderCount,
        });
        setEmail('');
        setName('');
        setPhone('');
      } else {
        setResult({ type: 'err', message: res.error.message });
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 shadow-sm space-y-5"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-char">
          <Sparkles className="h-3.5 w-3.5 text-ember" /> Free Email Membership
        </span>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-char">
          Join Star Rewards
        </h2>
        <p className="text-sm text-smoke">
          No passwords or accounts required. Simply subscribe with the email address you use at
          checkout — every eligible order placed with that email automatically earns Star Points.
        </p>
      </div>

      <div className="space-y-3.5">
        <div>
          <label
            htmlFor="rewards-email"
            className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
          >
            Email Address *
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
            <input
              id="rewards-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com.au"
              className="w-full rounded-xl border border-border-warm bg-cream/40 py-3 pl-10 pr-4 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="rewards-name"
              className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
            >
              Your Name (Optional)
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
              <input
                id="rewards-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Smith"
                className="w-full rounded-xl border border-border-warm bg-cream/40 py-3 pl-10 pr-4 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="rewards-phone"
              className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
            >
              Mobile Phone (Optional)
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
              <input
                id="rewards-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0412 345 678"
                className="w-full rounded-xl border border-border-warm bg-cream/40 py-3 pl-10 pr-4 text-sm text-char placeholder:text-smoke/60 focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/20"
              />
            </div>
          </div>
        </div>
      </div>

      {result && (
        <div
          role={result.type === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl border p-4 text-sm ${
            result.type === 'ok'
              ? 'border-herb/35 bg-herb/10 text-char'
              : 'border-chilli/35 bg-chilli/10 text-chilli'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {result.type === 'ok' && (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-herb mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">{result.message}</p>
              {result.type === 'ok' && result.tier && (
                <p className="text-xs text-smoke">
                  Current Tier: <strong className="text-char">{result.tier}</strong> · Points:{' '}
                  <strong className="font-mono text-ember">{result.points ?? 0} pts</strong>
                  {typeof result.linkedOrders === 'number' && result.linkedOrders > 0
                    ? ` · ${result.linkedOrders} past ${result.linkedOrders === 1 ? 'order' : 'orders'} linked`
                    : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-ember py-3.5 font-display text-xl font-extrabold uppercase tracking-wide text-cream shadow-lg shadow-ember/20 hover:bg-ember-dark disabled:opacity-60 transition cursor-pointer"
      >
        {isPending ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Subscribing…
          </>
        ) : (
          <>
            <Award className="h-5 w-5" />
            Subscribe to Star Rewards
          </>
        )}
      </button>
    </form>
  );
}
