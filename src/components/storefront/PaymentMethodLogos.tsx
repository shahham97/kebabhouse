import React from 'react';
import { Banknote } from 'lucide-react';

/**
 * Clean, transparent-background payment method badges for supported methods only:
 * Stripe (Visa, Mastercard), Apple Pay, Google Pay, and Pay on Pickup.
 * PayPal is intentionally excluded.
 */
export function PaymentMethodLogos({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
  const pillClass =
    variant === 'dark'
      ? 'inline-flex h-7 items-center justify-center rounded-md border border-cream/15 bg-cream/[0.06] px-2.5 text-cream/90'
      : 'inline-flex h-7 items-center justify-center rounded-md border border-border-warm bg-white px-2.5 text-char';

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Accepted payment methods: Visa, Mastercard, Apple Pay, Google Pay, Stripe, and Pay on Pickup"
    >
      {/* Visa */}
      <span className={pillClass} title="Visa">
        <svg viewBox="0 0 48 16" className="h-3.5 w-auto" aria-hidden="true">
          <text
            x="24"
            y="13"
            textAnchor="middle"
            fill="currentColor"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontStyle="italic"
            fontSize="14"
            letterSpacing="0.5"
          >
            VISA
          </text>
        </svg>
      </span>

      {/* Mastercard */}
      <span className={pillClass} title="Mastercard">
        <svg viewBox="0 0 36 22" className="h-4 w-auto" aria-hidden="true">
          <circle cx="13" cy="11" r="8" fill="#EB001B" />
          <circle cx="23" cy="11" r="8" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>

      {/* Apple Pay */}
      <span className={pillClass} title="Apple Pay">
        <svg viewBox="0 0 58 18" className="h-3.5 w-auto" aria-hidden="true">
          <path
            fill="currentColor"
            d="M11.6 4.7c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2zm.9 1.4c-1.4-.1-2.6.8-3.3.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.4-.1 0-2.3-.9-2.3-3.5 0-2.2 1.8-3.2 1.9-3.3-1-1.5-2.6-1.6-3.2-1.6z"
            transform="translate(0, -1) scale(0.82)"
          />
          <text
            x="20"
            y="13.5"
            fill="currentColor"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="12"
          >
            Pay
          </text>
        </svg>
      </span>

      {/* Google Pay */}
      <span className={pillClass} title="Google Pay">
        <svg viewBox="0 0 56 18" className="h-3.5 w-auto" aria-hidden="true">
          <text
            x="3"
            y="13.5"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="12"
          >
            <tspan fill="#4285F4">G</tspan>
            <tspan fill="currentColor" dx="2" fontWeight="600">
              Pay
            </tspan>
          </text>
        </svg>
      </span>

      {/* Stripe */}
      <span className={pillClass} title="Secured by Stripe">
        <svg viewBox="0 0 52 18" className="h-3.5 w-auto" aria-hidden="true">
          <text
            x="26"
            y="13.5"
            textAnchor="middle"
            fill="#635BFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="13"
            letterSpacing="-0.3"
          >
            stripe
          </text>
        </svg>
      </span>

      {/* Pay on Pickup */}
      <span className={pillClass} title="Pay on Pickup">
        <Banknote className="mr-1 h-3.5 w-3.5 text-saffron" />
        <span className="text-[11px] font-bold tracking-tight">Pay on Pickup</span>
      </span>
    </div>
  );
}
