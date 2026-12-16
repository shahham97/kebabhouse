'use client';

import React, { useMemo, useState } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { Loader2, Lock, ShieldCheck } from 'lucide-react';
import { formatAUD } from '@/lib/money';

const stripeCache = new Map<string, Promise<Stripe | null>>();

function getStripePromise(publishableKey: string): Promise<Stripe | null> {
  const existing = stripeCache.get(publishableKey);
  if (existing) return existing;
  const promise = loadStripe(publishableKey);
  stripeCache.set(publishableKey, promise);
  return promise;
}

export interface InitializedStripePayment {
  clientSecret: string;
  publicId: string;
  number: string;
  trackingToken: string;
  returnUrl: string;
}

export interface BillingDetailsInput {
  name: string;
  email: string;
  phone: string;
  address?: {
    line1: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
}

const STRIPE_APPEARANCE = {
  theme: 'stripe' as const,
  variables: {
    colorPrimary: '#C8401E',
    colorBackground: '#FFFFFF',
    colorText: '#1F1714',
    borderRadius: '12px',
  },
};

/* -------------------------------------------------------------------------- */
/*  1. Top Express Wallets Bar: Google Pay & Apple Pay                        */
/* -------------------------------------------------------------------------- */

interface ExpressInnerProps {
  disabled: boolean;
  onLockWallet: () => void;
  onUnlockWallet: () => void;
  onInitializeIntent: () => Promise<InitializedStripePayment | null>;
  onConfirmed: (
    order: Pick<InitializedStripePayment, 'publicId' | 'number' | 'trackingToken'>,
    paymentIntentId: string
  ) => void | Promise<void>;
  onError: (msg: string) => void;
}

function ExpressWalletInner({
  disabled,
  onLockWallet,
  onUnlockWallet,
  onInitializeIntent,
  onConfirmed,
  onError,
}: ExpressInnerProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [ready, setReady] = useState(false);
  const [hasWallets, setHasWallets] = useState(false);
  const [processing, setProcessing] = useState(false);

  return (
    <div className={disabled ? 'pointer-events-none opacity-45' : ''}>
      {!ready && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border-warm bg-cream/50 py-3.5 text-xs font-semibold text-smoke">
          <Loader2 className="h-4 w-4 animate-spin text-ember" />
          Checking Google Pay &amp; Apple Pay availability...
        </div>
      )}

      <div className={ready && !hasWallets ? 'hidden' : ''}>
        <ExpressCheckoutElement
          options={{
            buttonType: {
              applePay: 'buy',
              googlePay: 'buy',
            },
            buttonHeight: 46,
            layout: {
              maxColumns: 2,
              maxRows: 1,
              overflow: 'never',
            },
            wallets: {
              applePay: 'always',
              googlePay: 'always',
            },
            paymentMethodOrder: ['google_pay', 'apple_pay'],
          }}
          onReady={({ availablePaymentMethods }) => {
            setReady(true);
            const available = Boolean(
              availablePaymentMethods &&
                (availablePaymentMethods.googlePay || availablePaymentMethods.applePay)
            );
            setHasWallets(available);
          }}
          onClick={({ resolve }) => {
            onError('');
            onLockWallet();
            resolve();
          }}
          onCancel={() => {
            setProcessing(false);
            onUnlockWallet();
          }}
          onConfirm={async () => {
            if (!stripe || !elements || processing) return;
            setProcessing(true);
            onError('');

            const { error: submitError } = await elements.submit();
            if (submitError) {
              setProcessing(false);
              onUnlockWallet();
              onError(
                submitError.message || 'Please check your wallet details and try again.'
              );
              return;
            }

            const session = await onInitializeIntent();
            if (!session) {
              setProcessing(false);
              onUnlockWallet();
              return;
            }

            const { error, paymentIntent } = await stripe.confirmPayment({
              elements,
              clientSecret: session.clientSecret,
              confirmParams: {
                return_url: session.returnUrl,
              },
              redirect: 'if_required',
            });

            if (error) {
              setProcessing(false);
              onUnlockWallet();
              const safeMsg =
                error.type === 'card_error' || error.type === 'validation_error'
                  ? 'Your wallet payment could not be authorised. Please try again or use another method.'
                  : 'We could not complete your wallet payment right now. Please try again.';
              onError(safeMsg);
              return;
            }

            if (
              paymentIntent &&
              (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')
            ) {
              await onConfirmed(session, paymentIntent.id);
              return;
            }

            setProcessing(false);
            onUnlockWallet();
          }}
        />
      </div>

      {ready && !hasWallets && (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex items-center justify-center gap-2 rounded-xl border border-border-warm bg-cream/60 px-3 py-2.5 text-xs font-bold text-smoke">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#4285F4] shadow-xs">
              G
            </span>
            <span>Google Pay</span>
          </div>
          <div className="flex items-center justify-center gap-2 rounded-xl border border-border-warm bg-cream/60 px-3 py-2.5 text-xs font-bold text-smoke">
            <span className="text-sm leading-none"></span>
            <span>Apple Pay</span>
          </div>
          <p className="col-span-2 text-center text-[11px] text-smoke">
            Google Pay &amp; Apple Pay appear automatically on supported Chrome / Safari devices with a saved wallet.
          </p>
        </div>
      )}
    </div>
  );
}

export interface StripeExpressWalletBarProps {
  publishableKey: string;
  totalCents: number;
  disabled: boolean;
  onLockWallet: () => void;
  onUnlockWallet: () => void;
  onInitializeIntent: () => Promise<InitializedStripePayment | null>;
  onConfirmed: (
    order: Pick<InitializedStripePayment, 'publicId' | 'number' | 'trackingToken'>,
    paymentIntentId: string
  ) => void | Promise<void>;
  onError: (msg: string) => void;
}

export function StripeExpressWalletBar({
  publishableKey,
  totalCents,
  disabled,
  onLockWallet,
  onUnlockWallet,
  onInitializeIntent,
  onConfirmed,
  onError,
}: StripeExpressWalletBarProps) {
  const stripePromise = useMemo(() => getStripePromise(publishableKey), [publishableKey]);
  const safeAmount = Math.max(50, totalCents);

  return (
    <Elements
      stripe={stripePromise}
      options={{
        mode: 'payment',
        amount: safeAmount,
        currency: 'aud',
        appearance: STRIPE_APPEARANCE,
      }}
    >
      <ExpressWalletInner
        disabled={disabled}
        onLockWallet={onLockWallet}
        onUnlockWallet={onUnlockWallet}
        onInitializeIntent={onInitializeIntent}
        onConfirmed={onConfirmed}
        onError={onError}
      />
    </Elements>
  );
}

/* -------------------------------------------------------------------------- */
/*  2. Isolated Method Payment Form: strictly CARD or strictly AFTERPAY       */
/* -------------------------------------------------------------------------- */

interface MethodInnerProps {
  method: 'CARD' | 'AFTERPAY';
  totalCents: number;
  billingDetails: BillingDetailsInput;
  onEngageMethod: () => void;
  onInitializeIntent: () => Promise<InitializedStripePayment | null>;
  onConfirmed: (
    order: Pick<InitializedStripePayment, 'publicId' | 'number' | 'trackingToken'>,
    paymentIntentId: string
  ) => void | Promise<void>;
  onError: (msg: string) => void;
}

function StripeMethodInnerForm({
  method,
  totalCents,
  billingDetails,
  onEngageMethod,
  onInitializeIntent,
  onConfirmed,
  onError,
}: MethodInnerProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [confirming, setConfirming] = useState(false);
  const [elementReady, setElementReady] = useState(false);

  async function handleConfirm() {
    if (!stripe || !elements || confirming) return;
    setConfirming(true);
    onEngageMethod();
    onError('');

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setConfirming(false);
      onError(
        submitError.message ||
          (method === 'AFTERPAY'
            ? 'Please check your Afterpay details and try again.'
            : 'Please check your card details and try again.')
      );
      return;
    }

    const session = await onInitializeIntent();
    if (!session) {
      setConfirming(false);
      return;
    }

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      clientSecret: session.clientSecret,
      confirmParams: {
        return_url: session.returnUrl,
        payment_method_data: {
          billing_details: {
            name: billingDetails.name || undefined,
            email: billingDetails.email || undefined,
            phone: billingDetails.phone || undefined,
            address: billingDetails.address,
          },
        },
      },
      redirect: 'if_required',
    });

    if (error) {
      setConfirming(false);
      const safeMsg =
        error.type === 'card_error' || error.type === 'validation_error'
          ? method === 'AFTERPAY'
            ? 'Afterpay could not be authorised right now. Please check your details or try another payment method.'
            : 'Your card could not be authorised. Please check your card number, expiry, and CVC.'
          : 'We could not complete your payment right now. Please try again or change payment method.';
      onError(safeMsg);
      return;
    }

    if (
      paymentIntent &&
      (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')
    ) {
      await onConfirmed(session, paymentIntent.id);
      return;
    }

    setConfirming(false);
  }

  const instalmentCents = Math.round(totalCents / 4);

  return (
    <div className="space-y-4">
      {method === 'AFTERPAY' && (
        <div className="rounded-2xl border border-[#8CE8CB] bg-[#B2FCE4]/25 p-3.5 text-xs text-char">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold uppercase tracking-wide">
              4 Interest-Free Payments
            </span>
            <span className="font-mono font-extrabold">
              4 × {formatAUD(instalmentCents)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-smoke">
            You will be redirected securely to Afterpay to authorise your payment, then returned straight to your live order tracker.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-border-warm bg-white p-3.5 sm:p-4">
        {!elementReady && (
          <div className="flex items-center justify-center gap-2 py-6 text-xs font-semibold text-smoke">
            <Loader2 className="h-4 w-4 animate-spin text-ember" />
            Loading encrypted {method === 'AFTERPAY' ? 'Afterpay' : 'Card'} fields...
          </div>
        )}
        <PaymentElement
          onReady={() => setElementReady(true)}
          onFocus={() => onEngageMethod()}
          options={{
            layout: 'tabs',
            wallets: {
              applePay: 'never',
              googlePay: 'never',
            },
            defaultValues: {
              billingDetails: {
                name: billingDetails.name,
                email: billingDetails.email,
                phone: billingDetails.phone,
                address: billingDetails.address,
              },
            },
          }}
        />
      </div>

      <button
        type="button"
        disabled={!stripe || !elements || !elementReady || confirming}
        onClick={handleConfirm}
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-ember py-4 font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-cream shadow-xl shadow-ember/25 transition hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
      >
        {confirming ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            {method === 'AFTERPAY' ? 'Redirecting to Afterpay...' : 'Confirming Payment...'}
          </>
        ) : method === 'AFTERPAY' ? (
          <>
            <Lock className="h-5 w-5" />
            Continue to Afterpay · {formatAUD(totalCents)}
          </>
        ) : (
          <>
            <Lock className="h-5 w-5" />
            Pay {formatAUD(totalCents)} Now
          </>
        )}
      </button>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-smoke">
        <ShieldCheck className="h-3.5 w-3.5 text-herb shrink-0" />
        256-bit TLS encrypted · PCI-DSS Level 1 processed via Stripe
      </p>
    </div>
  );
}

export interface StripeMethodPaymentPanelProps {
  publishableKey: string;
  method: 'CARD' | 'AFTERPAY';
  totalCents: number;
  billingDetails: BillingDetailsInput;
  onEngageMethod: () => void;
  onInitializeIntent: () => Promise<InitializedStripePayment | null>;
  onConfirmed: (
    order: Pick<InitializedStripePayment, 'publicId' | 'number' | 'trackingToken'>,
    paymentIntentId: string
  ) => void | Promise<void>;
  onError: (msg: string) => void;
}

export function StripeMethodPaymentPanel({
  publishableKey,
  method,
  totalCents,
  billingDetails,
  onEngageMethod,
  onInitializeIntent,
  onConfirmed,
  onError,
}: StripeMethodPaymentPanelProps) {
  const stripePromise = useMemo(() => getStripePromise(publishableKey), [publishableKey]);
  const safeAmount = Math.max(50, totalCents);
  const allowedPaymentMethodTypes = useMemo(
    () => (method === 'AFTERPAY' ? ['afterpay_clearpay'] : ['card']),
    [method]
  );

  return (
    <Elements
      key={`${method}-${safeAmount}`}
      stripe={stripePromise}
      options={{
        mode: 'payment',
        amount: safeAmount,
        currency: 'aud',
        allowedPaymentMethodTypes,
        appearance: STRIPE_APPEARANCE,
      }}
    >
      <StripeMethodInnerForm
        method={method}
        totalCents={totalCents}
        billingDetails={billingDetails}
        onEngageMethod={onEngageMethod}
        onInitializeIntent={onInitializeIntent}
        onConfirmed={onConfirmed}
        onError={onError}
      />
    </Elements>
  );
}
