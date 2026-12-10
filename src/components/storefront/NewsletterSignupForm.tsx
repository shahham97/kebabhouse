'use client';

import React, { useState, useTransition } from 'react';
import { Sparkles, CheckCircle2, Loader2 } from 'lucide-react';
import { subscribeNewsletterAction } from '@/modules/storefront/actions';

export function NewsletterSignupForm() {
  const [email, setEmail] = useState('');
  const [isPending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await subscribeNewsletterAction({ email });
      if (res.ok) {
        setMsg({ type: 'ok', text: 'Subscribed! Watch your inbox for charcoal specials.' });
        setEmail('');
      } else {
        setMsg({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="rounded-2xl border border-saffron/25 bg-char-soft p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-saffron mb-1">
        <Sparkles className="h-3.5 w-3.5" /> VIP Offers &amp; Deals
      </p>
      <p className="text-xs text-cream/75 mb-2.5">
        Get exclusive Star Kebab promo codes &amp; weekend charcoal deals.
      </p>
      <form onSubmit={handleSubscribe} className="flex items-center gap-1.5">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email address"
          aria-label="Email address for VIP offers"
          className="min-w-0 flex-1 rounded-lg border border-cream/15 bg-char px-2.5 py-1.5 text-xs text-cream placeholder:text-cream/45 focus:border-saffron focus:outline-none"
        />
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-saffron px-3 py-1.5 text-xs font-bold text-char hover:bg-saffron/90 disabled:opacity-60 transition"
        >
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Join'}
        </button>
      </form>
      {msg && (
        <p
          className={`mt-2 flex items-center gap-1 text-[11px] font-medium ${
            msg.type === 'ok' ? 'text-saffron' : 'text-chilli'
          }`}
        >
          {msg.type === 'ok' && <CheckCircle2 className="h-3 w-3 shrink-0" />}
          <span>{msg.text}</span>
        </p>
      )}
    </div>
  );
}
