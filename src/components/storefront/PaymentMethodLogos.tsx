import React from 'react';
import { Banknote } from 'lucide-react';

/**
 * Clean, transparent-background payment method badges for supported methods:
 * Visa, Mastercard, Apple Pay, Google Pay (latest multi-color G mark), Afterpay, and Pay on Pickup.
 */
export function PaymentMethodLogos({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
  const pillClass =
    variant === 'dark'
      ? 'inline-flex h-7 items-center justify-center rounded-md border border-cream/15 bg-cream/[0.06] px-2.5 text-cream/90'
      : 'inline-flex h-7 items-center justify-center rounded-md border border-border-warm bg-white px-2.5 text-char';

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Accepted payment methods: Visa, Mastercard, Apple Pay, Google Pay, Afterpay, and Pay on Pickup"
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

      {/* Google Pay (Latest official 4-color G mark + Pay) */}
      <span className={pillClass} title="Google Pay">
        <svg viewBox="0 0 64 20" className="h-3.5 w-auto" aria-hidden="true">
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
            fill="currentColor"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="600"
            fontSize="12.5"
          >
            Pay
          </text>
        </svg>
      </span>

      {/* Afterpay */}
      <span
        className={
          variant === 'dark'
            ? 'inline-flex h-7 items-center justify-center rounded-md border border-[#B2FCE4]/40 bg-[#B2FCE4] px-2.5 text-[#000000]'
            : 'inline-flex h-7 items-center justify-center rounded-md border border-[#8CE8CB] bg-[#B2FCE4] px-2.5 text-[#000000]'
        }
        title="Afterpay"
      >
        <svg viewBox="0 0 76 18" className="h-3.5 w-auto" aria-hidden="true">
          <text
            x="2"
            y="13.2"
            fill="#000000"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="11.5"
            letterSpacing="-0.3"
          >
            afterpay
          </text>
          {/* Iconic Afterpay interlocking loop arrows */}
          <path
            d="M62.5 5.2l4.8 2.8-4.8 2.8V9.2l2.1-1.2-2.1-1.2V5.2zm-1.2 7.6l-4.8-2.8 4.8-2.8v1.6l-2.1 1.2 2.1 1.2v1.6z"
            fill="#000000"
            transform="translate(6, 0)"
          />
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
