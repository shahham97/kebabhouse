'use client';

import React, { useMemo, useState } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { Loader2, Lock } from 'lucide-react';
import { formatAUD } from '@/lib/money';

const stripeCache = new Map<string, Promise<Stripe | null>>();

function getStripePromise(publishableKey: string): Promise<Stripe | null> {
  const existing = stripeCache.get(publishableKey);
  if (existing) return existing;
  const promise = loadStripe(publishableKey);
  stripeCache.set(publishableKey, promise);
  return promise;
}

interface InnerFormProps {
  returnUrl: string;
  totalCents: number;
  onConfirmed: (paymentIntentId: string) => void | Promise<void>;
  onError: (msg: string) => void;
}

function StripePaymentInnerForm({
  returnUrl,
  totalCents,
  onConfirmed,
  onError,
}: InnerFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [confirming, setConfirming] = useState(false);

  async function handleConfirm() {
    if (!stripe || !elements) return;
    setConfirming(true);
    onError('');

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: returnUrl,
      },
      redirect: 'if_required',
    });

    if (error) {
      setConfirming(false);
      const safeMsg =
        error.type === 'card_error' || error.type === 'validation_error'
          ? 'Your payment could not be authorised. Please check your card or wallet details and try again.'
          : 'We could not complete your payment right now. Please try again or choose another method.';
      onError(safeMsg);
      return;
    }

    if (paymentIntent && (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')) {
      await onConfirmed(paymentIntent.id);
      return;
    }

    setConfirming(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border-warm bg-white p-4">
        <PaymentElement
          options={{
            layout: 'tabs',
            wallets: {
              applePay: 'auto',
              googlePay: 'auto',
            },
          }}
        />
      </div>

      <button
        type="button"
        disabled={!stripe || !elements || confirming}
        onClick={handleConfirm}
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ember py-4 font-display text-2xl font-extrabold uppercase tracking-wide text-cream shadow-xl shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
      >
        {confirming ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Confirming Payment...
          </>
        ) : (
          <>
            <Lock className="h-5 w-5" />
            Pay {formatAUD(totalCents)} Now
          </>
        )}
      </button>
    </div>
  );
}

export interface StripePaymentPanelProps {
  publishableKey: string;
  clientSecret: string;
  returnUrl: string;
  totalCents: number;
  onConfirmed: (paymentIntentId: string) => void | Promise<void>;
  onError: (msg: string) => void;
}

export function StripePaymentPanel({
  publishableKey,
  clientSecret,
  returnUrl,
  totalCents,
  onConfirmed,
  onError,
}: StripePaymentPanelProps) {
  const stripePromise = useMemo(() => getStripePromise(publishableKey), [publishableKey]);

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: 'stripe',
          variables: {
            colorPrimary: '#C8401E',
            colorBackground: '#FFFFFF',
            colorText: '#1F1714',
            borderRadius: '12px',
          },
        },
      }}
    >
      <StripePaymentInnerForm
        returnUrl={returnUrl}
        totalCents={totalCents}
        onConfirmed={onConfirmed}
        onError={onError}
      />
    </Elements>
  );
}
