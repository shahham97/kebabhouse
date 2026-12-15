'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FAF6EE',
          color: '#1F1714',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            backgroundColor: '#FFFFFF',
            border: '1px solid #E5DAC7',
            borderRadius: '24px',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ margin: '0 0 10px 0', fontSize: '24px', fontWeight: 800 }}>
            Something Went Wrong
          </h1>
          <p style={{ margin: '0 0 20px 0', fontSize: '14px', color: '#6B5E55', lineHeight: 1.6 }}>
            We experienced an unexpected interruption. Please try again in a moment.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              backgroundColor: '#C8401E',
              color: '#FAF6EE',
              border: 'none',
              borderRadius: '999px',
              padding: '12px 24px',
              fontSize: '14px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
