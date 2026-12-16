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
  const [walletHint, setWalletHint] = useState<string | null>(null);

  return (
    <div className={disabled ? 'pointer-events-none opacity-45' : ''}>
      {/* Always mount ExpressCheckoutElement visibly (never display:none) so Stripe fires onReady */}
      <div
        className={
          ready && hasWallets
            ? 'block'
            : 'h-0 overflow-hidden opacity-0 pointer-events-none'
        }
      >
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
              applePay: 'auto',
              googlePay: 'auto',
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
            setWalletHint(null);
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

      {/* Responsive, clickable Google Pay & Apple Pay buttons when native device wallet isn't active */}
      {!(ready && hasWallets) && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                setWalletHint(
                  'Google Pay is not active in this browser session. To use one-tap Google Pay, open https://starkebabhouse.com.au in Chrome with a saved Google Wallet card — or pay instantly with Card or Afterpay below.'
                )
              }
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#000000] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#1f1f1f] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <svg viewBox="0 0 64 20" className="h-4 w-auto" aria-hidden="true">
                <g transform="translate(1, 2) scale(0.68)">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </g>
                <text
                  x="22"
                  y="14.5"
                  fill="#FFFFFF"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  fontWeight="600"
                  fontSize="12.5"
                >
                  Pay
                </text>
              </svg>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                setWalletHint(
                  'Apple Pay is only supported in Safari on an Apple device with Apple Wallet configured on https://starkebabhouse.com.au — or pay instantly with Card or Afterpay below.'
                )
              }
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#000000] px-3 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#1f1f1f] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <svg viewBox="0 0 58 18" className="h-4 w-auto" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M11.6 4.7c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2zm.9 1.4c-1.4-.1-2.6.8-3.3.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.4-.1 0-2.3-.9-2.3-3.5 0-2.2 1.8-3.2 1.9-3.3-1-1.5-2.6-1.6-3.2-1.6z"
                  transform="translate(0, -1) scale(0.82)"
                />
                <text
                  x="20"
                  y="13.5"
                  fill="#FFFFFF"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  fontWeight="700"
                  fontSize="12"
                >
                  Pay
                </text>
              </svg>
            </button>
          </div>
          {walletHint && (
            <p
              role="status"
              className="rounded-xl border border-ember/30 bg-ember/5 px-3.5 py-2.5 text-xs font-medium text-char"
            >
              {walletHint}
            </p>
          )}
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
