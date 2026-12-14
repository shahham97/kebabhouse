'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BellRing, CheckCircle2, Volume2, VolumeX, X, ArrowRight, ShoppingBag } from 'lucide-react';
import { formatAUD } from '@/lib/money';
import {
  isStaffAlertMuted,
  playIncomingOrderAlertSound,
  playOrderReadyAlertSound,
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
  kind: 'order' | 'ready' | 'update' | 'customer';
  status?: string;
  email?: string;
  actorName?: string;
}

interface StaffOrderNotifierProps {
  storeId: string;
  roleName: string;
  ordersHref?: string;
  staffId?: string;
  canHandleReadyOrders?: boolean;
  screenType?: 'kitchen' | 'till' | 'admin' | 'storefront';
}

// Notifications stay on screen until dismissed (or the page is refreshed).
const MAX_VISIBLE_TOASTS = 20;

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
  staffId,
  canHandleReadyOrders = true,
  screenType = 'till',
}: StaffOrderNotifierProps) {
  const [toasts, setToasts] = useState<IncomingOrderToast[]>([]);
  const [muted, setMuted] = useState(false);

  const seenOrderIdsRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const pushIncomingOrder = useCallback(
    (kind: 'order' | 'ready' | 'update' | 'customer', payload: {
      status?: string;
      email?: string;
      orderId?: string;
      orderNumber?: string;
      fulfilment?: string;
      channel?: string;
      totalCents?: number;
      itemCount?: number;
      customerName?: string;
      actorId?: string;
      actorName?: string;
    }) => {
      // Order Ready alarm is targeted specifically to logged-in staff on duty who handle handoffs,
      // and is suppressed on the kitchen screen of the same user who just bumped it ready.
      if (kind === 'ready') {
        if (!canHandleReadyOrders) return;
        if (screenType === 'kitchen' && payload.actorId && staffId && payload.actorId === staffId) {
          return;
        }
      }

      const orderId = payload.orderId || `evt_${Date.now()}`;
      const dedupKey =
        kind === 'update'
          ? `upd:${orderId}:${payload.status ?? ''}:${Date.now()}`
          : kind === 'ready'
            ? `ready:${orderId}:${Math.floor(Date.now() / 3000)}`
            : `${kind}:${orderId}`;
      if (seenOrderIdsRef.current.has(dedupKey)) return;
      seenOrderIdsRef.current.add(dedupKey);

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
        orderNumber: payload.orderNumber || 'Order',
        fulfilment: formatFulfilmentLabel(payload.fulfilment),
        channel: payload.channel || 'WEB',
        totalCents: typeof payload.totalCents === 'number' ? payload.totalCents : undefined,
        itemCount: typeof payload.itemCount === 'number' ? payload.itemCount : undefined,
        customerName: payload.customerName || undefined,
        receivedAt: timeLabel,
        kind,
        status: payload.status,
        email: payload.email,
        actorName: payload.actorName,
      };

      // Play distinct sound depending on event type:
      // - 'ready': bright pass-counter Order Ready alarm for on-duty staff
      // - 'order' / others: classic service-bell double chime for incoming orders
      if (kind === 'ready') {
        playOrderReadyAlertSound();
      } else {
        playIncomingOrderAlertSound();
      }

      setToasts((prev) => [nextToast, ...prev].slice(0, MAX_VISIBLE_TOASTS));
    },
    [canHandleReadyOrders, screenType, staffId]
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

      const makeHandler = (kind: 'order' | 'ready' | 'update' | 'customer') => (evt: Event) => {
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
              status?: string;
              email?: string;
              actorId?: string;
              actorName?: string;
            };
          };
          if (parsed?.payload) {
            pushIncomingOrder(kind, parsed.payload);
          }
        } catch {
          // Ignore malformed SSE payload
        }
      };

      es.addEventListener('order.created', makeHandler('order'));
      es.addEventListener('order.paid', makeHandler('order'));
      es.addEventListener('order.ready', makeHandler('ready'));
      for (const name of ['order.updated', 'order.cancelled', 'order.fired']) {
        es.addEventListener(name, makeHandler('update'));
      }
      es.addEventListener('customer.registered', makeHandler('customer'));
    } catch {
      // Ignore EventSource errors in unsupported environments
    }

    return () => {
      es?.close();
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
      className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col gap-2.5 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[370px] max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-1.5rem)] overflow-y-auto"
    >
      {toasts.map((toast) => {
        const isReady = toast.kind === 'ready';
        return (
        <div
          key={toast.id}
          data-testid={isReady ? 'order-ready-popup' : 'incoming-order-popup'}
          className={`order-toast-in pointer-events-auto relative overflow-hidden rounded-2xl border bg-char text-cream shadow-2xl shadow-char/50 ${
            isReady
              ? 'border-herb/80 ring-2 ring-herb/60'
              : 'border-saffron/55 ring-1 ring-ember/40'
          }`}
        >
          <div className="p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-cream shadow-md ring-2 ${
                    isReady
                      ? 'bg-herb ring-herb/60'
                      : 'bg-ember ring-saffron/50'
                  }`}
                >
                  {isReady ? (
                    <CheckCircle2 className="h-5 w-5 order-bell-wiggle" />
                  ) : (
                    <BellRing className="h-5 w-5 order-bell-wiggle" />
                  )}
                  <span className="absolute -right-1 -top-1 flex h-3 w-3">
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                        isReady ? 'bg-herb' : 'bg-saffron'
                      }`}
                    />
                    <span
                      className={`relative inline-flex h-3 w-3 rounded-full ${
                        isReady ? 'bg-herb' : 'bg-saffron'
                      }`}
                    />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-mono text-[10px] font-bold uppercase tracking-widest ${
                        isReady ? 'text-herb' : 'text-saffron'
                      }`}
                    >
                      {toast.kind === 'ready'
                        ? 'Order Ready — Action Needed'
                        : toast.kind === 'customer'
                          ? 'New Customer Account'
                          : toast.kind === 'update'
                            ? 'Order Update'
                            : 'New Order Incoming'}
                    </span>
                    <span className="rounded bg-char-soft px-1.5 py-0.5 font-mono text-[10px] text-cream/75">
                      {toast.channel}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-display text-xl font-extrabold tracking-wide text-cream">
                    {toast.kind === 'customer'
                      ? toast.customerName || 'New customer'
                      : toast.kind === 'ready'
                        ? `${toast.orderNumber} · READY`
                        : toast.kind === 'update' && toast.status
                          ? `${toast.orderNumber} · ${toast.status.replace(/_/g, ' ')}`
                          : toast.orderNumber}
                    {toast.totalCents !== undefined && (
                      <span className="ml-2 font-mono text-sm font-bold text-saffron tabular-nums">
                        {formatAUD(toast.totalCents)}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-cream/80">
                    {toast.kind === 'customer' ? toast.email : toast.customerName ? `${toast.customerName} · ` : ''}
                    {toast.kind !== 'customer' && toast.fulfilment}
                    {toast.kind === 'ready' && toast.actorName ? ` · Marked ready by ${toast.actorName}` : ''}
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
                <ShoppingBag className={`h-3.5 w-3.5 ${isReady ? 'text-herb' : 'text-saffron'}`} />
                {roleName} · {toast.receivedAt}
              </span>

              <Link
                href={toast.kind === 'customer' ? '/admin/customers' : ordersHref}
                onClick={() => dismissToast(toast.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-cream transition ${
                  isReady ? 'bg-herb hover:bg-herb/90' : 'bg-ember hover:bg-ember-dark'
                }`}
              >
                {toast.kind === 'customer'
                  ? 'View Customers'
                  : isReady
                    ? 'Handle Handoff'
                    : 'View Order'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

        </div>
        );
      })}
    </div>
  );
}
