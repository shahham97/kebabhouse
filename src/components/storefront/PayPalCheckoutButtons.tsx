'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface PendingOrderRef {
  publicId: string;
  number: string;
  trackingToken: string;
}

interface PayPalNamespace {
  Buttons?: (options: {
    style?: {
      layout?: 'vertical' | 'horizontal';
      color?: 'gold' | 'blue' | 'silver' | 'white' | 'black';
      shape?: 'rect' | 'pill';
      label?: 'paypal' | 'checkout' | 'pay';
      height?: number;
    };
    createOrder: () => Promise<string>;
    onApprove: (data: { orderID: string }) => Promise<void>;
    onError?: (err: unknown) => void;
    onCancel?: () => void;
  }) => {
    render: (container: HTMLElement) => Promise<void>;
    close?: () => Promise<void>;
  };
}

declare global {
  interface Window {
    paypal?: PayPalNamespace;
  }
}

export interface PayPalCheckoutButtonsProps {
  clientId: string;
  disabled?: boolean;
  onCreatePendingOrder: () => Promise<PendingOrderRef | null>;
  onPaymentCaptured: (order: PendingOrderRef) => void;
  onError: (msg: string) => void;
}

export function PayPalCheckoutButtons({
  clientId,
  disabled = false,
  onCreatePendingOrder,
  onPaymentCaptured,
  onError,
}: PayPalCheckoutButtonsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pendingOrderRef = useRef<PendingOrderRef | null>(null);
  const callbacksRef = useRef({ onCreatePendingOrder, onPaymentCaptured, onError });
  callbacksRef.current = { onCreatePendingOrder, onPaymentCaptured, onError };

  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);

  useEffect(() => {
    if (!clientId) return;

    const scriptId = 'sk-paypal-js-sdk';
    const existing = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (window.paypal?.Buttons) {
      setSdkReady(true);
      return;
    }

    if (existing) {
      const onLoad = () => setSdkReady(true);
      const onErr = () => setSdkError('Unable to load PayPal Checkout SDK.');
      existing.addEventListener('load', onLoad);
      existing.addEventListener('error', onErr);
      return () => {
        existing.removeEventListener('load', onLoad);
        existing.removeEventListener('error', onErr);
      };
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
      clientId
    )}&currency=AUD&intent=capture&components=buttons&enable-funding=paylater`;
    script.async = true;
    script.onload = () => setSdkReady(true);
    script.onerror = () => setSdkError('Unable to load PayPal Checkout SDK.');
    document.body.appendChild(script);
  }, [clientId]);

  useEffect(() => {
    if (!sdkReady || !containerRef.current || !window.paypal?.Buttons) return;

    const container = containerRef.current;
    container.innerHTML = '';

    const buttons = window.paypal.Buttons({
      style: {
        layout: 'vertical',
        color: 'gold',
        shape: 'pill',
        label: 'paypal',
        height: 46,
      },
      createOrder: async () => {
        callbacksRef.current.onError('');
        const pending = await callbacksRef.current.onCreatePendingOrder();
        if (!pending) {
          throw new Error('Please check your order details before paying with PayPal.');
        }
        pendingOrderRef.current = pending;

        const res = await fetch('/api/payments/paypal/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            publicId: pending.publicId,
            trackingToken: pending.trackingToken,
          }),
        });
        const data = (await res.json()) as { paypalOrderId?: string; error?: string };
        if (!res.ok || !data.paypalOrderId) {
          const msg = data.error || 'Failed to start PayPal checkout';
          callbacksRef.current.onError(msg);
          throw new Error(msg);
        }
        return data.paypalOrderId;
      },
      onApprove: async (data) => {
        const pending = pendingOrderRef.current;
        if (!pending) {
          callbacksRef.current.onError('Missing pending order reference for PayPal capture.');
          return;
        }
        const res = await fetch('/api/payments/paypal/capture', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paypalOrderId: data.orderID,
            publicId: pending.publicId,
            trackingToken: pending.trackingToken,
          }),
        });
        const body = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !body.ok) {
          callbacksRef.current.onError(body.error || 'PayPal capture failed. Please try again.');
          return;
        }
        callbacksRef.current.onPaymentCaptured(pending);
      },
      onError: (err) => {
        const msg = err instanceof Error ? err.message : 'PayPal checkout encountered an error.';
        callbacksRef.current.onError(msg);
      },
    });

    buttons.render(container).catch(() => {
      setSdkError('Unable to render PayPal buttons.');
    });

    return () => {
      buttons.close?.().catch(() => {});
    };
  }, [sdkReady]);

  if (sdkError) {
    return (
      <div className="rounded-xl border border-chilli/30 bg-chilli/10 p-3 text-xs font-semibold text-chilli">
        {sdkError}
      </div>
    );
  }

  return (
    <div className={disabled ? 'pointer-events-none opacity-50' : ''}>
      {!sdkReady && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border-warm bg-cream/50 py-4 text-xs font-semibold text-smoke">
          <Loader2 className="h-4 w-4 animate-spin text-ember" />
          Loading PayPal &amp; Pay in 4...
        </div>
      )}
      <div ref={containerRef} />
    </div>
  );
}
