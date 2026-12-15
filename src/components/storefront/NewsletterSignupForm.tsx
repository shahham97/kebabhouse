'use client';

import React, { useState, useTransition } from 'react';
import { CheckCircle2, Loader2, ArrowRight } from 'lucide-react';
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
        setMsg({ type: 'ok', text: 'Subscribed to VIP offers & Star Rewards.' });
        setEmail('');
      } else {
        setMsg({ type: 'err', text: res.error.message });
      }
    });
  };

  return (
    <div className="pt-3 border-t border-cream/10 space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-cream/65">
        VIP Offers &amp; Star Rewards
      </p>
      <form onSubmit={handleSubscribe} className="flex items-center gap-1.5">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email for weekly deals"
          aria-label="Email address for VIP offers"
          className="min-w-0 flex-1 rounded-lg border border-cream/15 bg-char-soft/60 px-2.5 py-1.5 text-xs text-cream placeholder:text-cream/40 focus:border-saffron focus:outline-none"
        />
        <button
          type="submit"
          disabled={isPending}
          aria-label="Subscribe to VIP offers"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-saffron/90 px-2.5 py-1.5 text-xs font-bold text-char hover:bg-saffron disabled:opacity-60 transition cursor-pointer"
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ArrowRight className="h-3.5 w-3.5" />
          )}
        </button>
      </form>
      {msg && (
        <p
          className={`flex items-center gap-1 text-[11px] font-medium ${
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
