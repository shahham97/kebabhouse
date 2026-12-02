'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BellRing, Volume2, VolumeX, X, ArrowRight, ShoppingBag } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  isStaffAlertMuted,
  playIncomingOrderAlertSound,
  primeAudioContext,
  setStaffAlertMuted,
} from '@/lib/sound-engine';

interface IncomingOrderToast {
  id: string;
  orderId: string;
  orderNumber: string;
  fulfilment: string;
  channel: string;
  totalCents?: number;
  itemCount?: number;
  customerName?: string;
  receivedAt: string;
}

interface StaffOrderNotifierProps {
  storeId: string;
  roleName: string;
  ordersHref?: string;
}

const AUTO_DISMISS_MS = 12_000;
const MAX_VISIBLE_TOASTS = 3;

function formatFulfilmentLabel(raw?: string): string {
  if (!raw) return 'Order';
  switch (raw) {
    case 'DINE_IN':
      return 'Dine-In';
    case 'DELIVERY':
      return 'Delivery';
    case 'PICKUP':
      return 'Pickup';
    default:
      return raw.replace(/_/g, ' ');
  }
}

export function StaffOrderNotifier({
  storeId,
  roleName,
  ordersHref = '/till',
}: StaffOrderNotifierProps) {
  const [toasts, setToasts] = useState<IncomingOrderToast[]>([]);
  const [muted, setMuted] = useState(false);

  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((toastId: string) => {
    const timer = timersRef.current.get(toastId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(toastId);
    }
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const pushIncomingOrder = useCallback(
    (payload: {
      orderId?: string;
      orderNumber?: string;
      fulfilment?: string;
      channel?: string;
      totalCents?: number;
      itemCount?: number;
      customerName?: string;
    }) => {
      const orderId = payload.orderId || `evt_${Date.now()}`;
      if (seenOrderIdsRef.current.has(orderId)) return;
      seenOrderIdsRef.current.add(orderId);

      // Keep deduplication cache bounded
      if (seenOrderIdsRef.current.size > 200) {
        const first = seenOrderIdsRef.current.values().next().value;
        if (first) seenOrderIdsRef.current.delete(first);
      }

      const toastId = `${orderId}_${Date.now()}`;
      const timeLabel = new Intl.DateTimeFormat('en-AU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(new Date());

      const nextToast: IncomingOrderToast = {
        id: toastId,
        orderId,
        orderNumber: payload.orderNumber || 'New Order',
        fulfilment: formatFulfilmentLabel(payload.fulfilment),
        channel: payload.channel || 'WEB',
        totalCents: typeof payload.totalCents === 'number' ? payload.totalCents : undefined,
        itemCount: typeof payload.itemCount === 'number' ? payload.itemCount : undefined,
        customerName: payload.customerName || undefined,
        receivedAt: timeLabel,
      };

      // Play distinct service-bell double chime for incoming orders
      playIncomingOrderAlertSound();

      setToasts((prev) => [nextToast, ...prev].slice(0, MAX_VISIBLE_TOASTS));

      const timer = window.setTimeout(() => {
        dismissToast(toastId);
      }, AUTO_DISMISS_MS);
      timersRef.current.set(toastId, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    primeAudioContext();
    setMuted(isStaffAlertMuted());
  }, []);

  useEffect(() => {
    if (!storeId) return;

    const channel = `store:${storeId}:till`;
    let es: EventSource | null = null;

    try {
      es = new EventSource(`/api/realtime/stream?channel=${encodeURIComponent(channel)}`);

      const handleOrderEvent = (evt: Event) => {
        try {
          const msgEvent = evt as MessageEvent<string>;
          const parsed = JSON.parse(msgEvent.data) as {
            payload?: {
              orderId?: string;
              orderNumber?: string;
              fulfilment?: string;
              channel?: string;
              totalCents?: number;
              itemCount?: number;
              customerName?: string;
            };
          };
          if (parsed?.payload) {
            pushIncomingOrder(parsed.payload);
          }
        } catch {
          // Ignore malformed SSE payload
        }
      };

      es.addEventListener('order.created', handleOrderEvent);
      es.addEventListener('order.paid', handleOrderEvent);
    } catch {
      // Ignore EventSource errors in unsupported environments
    }

    const activeTimers = timersRef.current;
    return () => {
      es?.close();
      activeTimers.forEach((t) => window.clearTimeout(t));
      activeTimers.clear();
    };
  }, [storeId, pushIncomingOrder]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setStaffAlertMuted(next);
    if (!next) {
      playIncomingOrderAlertSound(true);
    }
  }

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-label="Incoming order notifications"
      data-testid="staff-order-notifier"
      className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col gap-2.5 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[370px] max-w-[calc(100vw-1.5rem)]"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          data-testid="incoming-order-popup"
          className="order-toast-in pointer-events-auto relative overflow-hidden rounded-2xl border border-saffron/55 bg-char text-cream shadow-2xl shadow-char/50 ring-1 ring-ember/40"
        >
          <div className="p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ember text-cream shadow-md ring-2 ring-saffron/50">
                  <BellRing className="h-5 w-5 order-bell-wiggle" />
                  <span className="absolute -right-1 -top-1 flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-saffron opacity-75" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-saffron" />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-saffron">
                      New Order Incoming
                    </span>
                    <span className="rounded bg-char-soft px-1.5 py-0.5 font-mono text-[10px] text-cream/75">
                      {toast.channel}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-display text-xl font-extrabold tracking-wide text-cream">
                    {toast.orderNumber}
                    {toast.totalCents !== undefined && (
                      <span className="ml-2 font-mono text-sm font-bold text-saffron tabular-nums">
                        {formatAUD(toast.totalCents)}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-cream/80">
                    {toast.customerName ? `${toast.customerName} · ` : ''}
                    {toast.fulfilment}
                    {toast.itemCount ? ` · ${toast.itemCount} ${toast.itemCount === 1 ? 'item' : 'items'}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={muted ? 'Unmute order alert sound' : 'Mute order alert sound'}
                  aria-label={muted ? 'Unmute order alert sound' : 'Mute order alert sound'}
                  className="rounded-lg p-1.5 text-cream/70 transition hover:bg-char-soft hover:text-saffron cursor-pointer"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss order notification"
                  className="rounded-lg p-1.5 text-cream/70 transition hover:bg-char-soft hover:text-cream cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-cream/10 pt-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-cream/65">
                <ShoppingBag className="h-3.5 w-3.5 text-saffron" />
                {roleName} · {toast.receivedAt}
              </span>

              <Link
                href={ordersHref}
                onClick={() => dismissToast(toast.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-ember px-3 py-1.5 text-xs font-bold text-cream transition hover:bg-ember-dark"
              >
                View Order
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Smooth auto-dismiss progress bar */}
          <div className="h-1 w-full bg-char-soft">
            <div className="order-toast-progress h-full bg-gradient-to-r from-ember via-saffron to-ember" />
          </div>
        </div>
      ))}
    </div>
  );
}
