'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, Home } from 'lucide-react';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[AppErrorBoundary]', error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-cream px-4 py-16 text-char">
      <div className="max-w-md w-full rounded-3xl border border-border-warm bg-white p-8 text-center shadow-sm space-y-5">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-ember">
          Temporary Interruption
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-char">
          Something Went Wrong
        </h1>
        <p className="text-sm text-smoke leading-relaxed">
          We encountered a brief issue while loading this page. Please try refreshing or return to
          the homepage.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-bold text-cream hover:bg-ember-dark transition cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" /> Try Again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-border-warm px-6 py-3 text-sm font-bold text-char hover:border-ember transition"
          >
            <Home className="h-4 w-4" /> Home
          </Link>
        </div>
      </div>
    </div>
  );
}
