import React from 'react';
import Image from 'next/image';

interface BrandLogoLoaderProps {
  label?: string;
  compact?: boolean;
}

/**
 * Official Star Kebab House brand loader featuring the store logo
 * surrounded by a lightweight, GPU-composited ember/saffron ring.
 */
export function BrandLogoLoader({ label = 'Loading...', compact = false }: BrandLogoLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={
        compact
          ? 'flex flex-col items-center justify-center gap-3 py-12'
          : 'flex min-h-[55vh] w-full flex-col items-center justify-center gap-4 px-4 py-16'
      }
    >
      <div className="relative flex h-28 w-28 items-center justify-center">
        {/* Soft warm glow */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full bg-saffron/20 blur-md brand-loader-pulse"
        />
        {/* Outer static track */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-[3px] border-border-warm/80"
        />
        {/* Rotating ember/saffron arc */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-ember border-r-saffron brand-loader-spin"
        />
        {/* Official logo */}
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-cream shadow-sm">
          <Image
            src="/images/logo-transparent.png"
            alt="Star Kebab House"
            width={76}
            height={50}
            sizes="80px"
            priority
            className="h-12 w-auto object-contain brand-loader-pulse"
          />
        </div>
      </div>

      <span className="font-display text-sm font-bold uppercase tracking-[0.22em] text-char/70">
        {label}
      </span>
    </div>
  );
}
