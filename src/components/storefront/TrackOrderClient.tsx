'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  PackageSearch,
  ArrowRight,
  AlertCircle,
  Flame,
  Mail,
  Hash,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { lookupOrderForTrackingAction } from '@/modules/storefront/actions';
import { formatAUD } from '@/lib/money';
import { setActiveSessionOrder } from './FloatingOrderTracker';

interface MatchedOrderSummary {
  publicId: string;
  number: string;
  trackingToken: string;
  status: string;
  paymentStatus: string;
  fulfilment: string;
  totalCents: number;
  createdAt: string;
}

export function TrackOrderClient() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [matchedOrders, setMatchedOrders] = useState<MatchedOrderSummary[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMatchedOrders([]);

    const cleanOrder = orderNumber.trim();
    const cleanEmail = email.trim();

    if (!cleanOrder && !cleanEmail) {
      setError('Enter either your order number OR your email address to track your order.');
      return;
    }

    startTransition(async () => {
      const res = await lookupOrderForTrackingAction({
        orderNumber: cleanOrder,
        email: cleanEmail,
      });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }

      if (res.data.mode === 'order_number' && res.data.orders.length === 1) {
        const order = res.data.orders[0]!;
        setActiveSessionOrder({
          publicId: order.publicId,
          number: order.number,
          trackingToken: order.trackingToken,
        });
        router.push(
          `/order/${encodeURIComponent(order.publicId)}?t=${encodeURIComponent(order.trackingToken)}`
        );
        return;
      }

      setMatchedOrders(res.data.orders);
    });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 sm:py-16 space-y-8">
      <div className="rounded-3xl bg-char px-6 py-8 sm:px-10 text-cream relative overflow-hidden">
        <div className="relative space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-saffron">
            <Flame className="h-3.5 w-3.5" /> Live Grill Tracker
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide leading-none">
            Track Your <span className="text-saffron">Order</span>
          </h1>
          <p className="text-sm text-cream/80 max-w-xl">
            Enter either your order number or the email address used at checkout — no account
            required.
          </p>
        </div>
      </div>

      <section className="rounded-3xl border border-border-warm bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char flex items-center gap-2">
            <PackageSearch className="h-5 w-5 text-ember" /> Find Your Order
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-smoke">
            <ShieldCheck className="h-3.5 w-3.5 text-herb" /> Only one field required
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-chilli/30 bg-chilli/10 px-3.5 py-2.5 text-sm font-medium text-chilli"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label
                htmlFor="track-number"
                className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
              >
                Order Number
              </label>
              <div className="relative">
                <Hash className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
                <input
                  id="track-number"
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="SK-0001"
                  className="w-full rounded-xl border border-border-warm bg-cream/40 py-3 pl-9 pr-3.5 font-mono text-sm text-char placeholder:text-smoke/50 focus:outline-none focus:ring-2 focus:ring-ember"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="track-email"
                className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5"
              >
                Or Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-smoke" />
                <input
                  id="track-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com.au"
                  className="w-full rounded-xl border border-border-warm bg-cream/40 py-3 pl-9 pr-3.5 text-sm text-char placeholder:text-smoke/50 focus:outline-none focus:ring-2 focus:ring-ember"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-ember hover:bg-ember-dark disabled:opacity-60 px-7 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-cream shadow-md transition cursor-pointer"
          >
            <span>{isPending ? 'Searching…' : 'Track Order'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </section>

      {matchedOrders.length > 0 && (
        <section className="rounded-3xl border border-border-warm bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char flex items-center gap-2">
            <Clock className="h-5 w-5 text-ember" /> Matching Orders ({matchedOrders.length})
          </h2>
          <div className="space-y-3">
            {matchedOrders.map((o) => (
              <Link
                key={o.publicId}
                href={`/order/${encodeURIComponent(o.publicId)}?t=${encodeURIComponent(o.trackingToken)}`}
                onClick={() =>
                  setActiveSessionOrder({
                    publicId: o.publicId,
                    number: o.number,
                    trackingToken: o.trackingToken,
                  })
                }
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-warm bg-cream/40 hover:border-ember hover:bg-cream px-4 py-3.5 transition"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-extrabold text-char">{o.number}</span>
                    <span className="rounded-full bg-char px-2.5 py-0.5 text-[10px] font-bold uppercase text-saffron">
                      {o.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-smoke">
                    {o.fulfilment} ·{' '}
                    {new Date(o.createdAt).toLocaleString('en-AU', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-char tabular-nums">
                    {formatAUD(o.totalCents)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-ember">
                    View Live <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
