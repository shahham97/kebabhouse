'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CheckCircle2,
  Flame,
  PackageCheck,
  Truck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ActiveSessionOrderRef {
  publicId: string;
  number: string;
  trackingToken: string;
}

interface LiveOrderStatusPayload {
  publicId: string;
  number: string;
  status: string;
  paymentStatus: string;
  fulfilment: string;
  promisedAt: string;
}

const SESSION_ACTIVE_ORDER_KEY = 'sk_active_session_order_v1';
const ACTIVE_ORDER_EVENT = 'sk:active-order-changed';

const TERMINAL_STATUSES = new Set([
  'COMPLETED',
  'COLLECTED',
  'SERVED',
  'CANCELLED',
  'REFUNDED',
]);

export function setActiveSessionOrder(ref: ActiveSessionOrderRef) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_ACTIVE_ORDER_KEY, JSON.stringify(ref));
    window.dispatchEvent(new Event(ACTIVE_ORDER_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function clearActiveSessionOrder() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_ACTIVE_ORDER_KEY);
    window.dispatchEvent(new Event(ACTIVE_ORDER_EVENT));
  } catch {
    // ignore
  }
}

export function getActiveSessionOrder(): ActiveSessionOrderRef | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_ACTIVE_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionOrderRef>;
    if (parsed.publicId && parsed.number && parsed.trackingToken) {
      return {
        publicId: parsed.publicId,
        number: parsed.number,
        trackingToken: parsed.trackingToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getStageIndex(status: string): number {
  switch (status) {
    case 'PENDING_PAYMENT':
    case 'PLACED':
    case 'SCHEDULED':
    case 'IN_KITCHEN':
      return 0;
    case 'PREPARING':
      return 1;
    case 'READY':
    case 'OUT_FOR_DELIVERY':
      return 2;
    case 'SERVED':
    case 'COLLECTED':
    case 'COMPLETED':
      return 3;
    default:
      return 0;
  }
}

/**
 * Left-edge 4-block vertical (bottom-to-top / upside-down) live order status bar.
 * - Remembers recent incomplete orders by device IP across closed browser tabs.
 * - Close button at the bottom of the last block hides it for the current view;
 *   refreshing the page brings it back automatically until the order is completed.
 * - Auto-closes permanently once the order reaches a completed/terminal state.
 */
export function FloatingOrderTracker() {
  const pathname = usePathname();
  const [orderRef, setOrderRef] = useState<ActiveSessionOrderRef | null>(null);
  const [live, setLive] = useState<LiveOrderStatusPayload | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [exiting, setExiting] = useState(false);

  // Sync from sessionStorage on mount, or recover recent incomplete order by device IP
  useEffect(() => {
    let cancelled = false;

    const recoverByIp = async () => {
      try {
        const res = await fetch('/api/orders/active-status?byIp=1', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as
          | { active: false }
          | ({ active: true; trackingToken: string } & LiveOrderStatusPayload);
        if (cancelled || !data.active) return;

        const recoveredRef: ActiveSessionOrderRef = {
          publicId: data.publicId,
          number: data.number,
          trackingToken: data.trackingToken,
        };
        setOrderRef(recoveredRef);
        setLive({
          publicId: data.publicId,
          number: data.number,
          status: data.status,
          paymentStatus: data.paymentStatus,
          fulfilment: data.fulfilment,
          promisedAt: data.promisedAt,
        });
        try {
          window.sessionStorage.setItem(SESSION_ACTIVE_ORDER_KEY, JSON.stringify(recoveredRef));
        } catch {
          // ignore
        }
      } catch {
        // ignore transient errors
      }
    };

    const sync = () => {
      const ref = getActiveSessionOrder();
      if (ref) {
        setOrderRef(ref);
      } else {
        setOrderRef(null);
        setLive(null);
        void recoverByIp();
      }
    };

    sync();
    window.addEventListener(ACTIVE_ORDER_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(ACTIVE_ORDER_EVENT, sync);
    };
  }, []);

  const fetchStatus = useCallback(async (ref: ActiveSessionOrderRef) => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      const res = await fetch(
        `/api/orders/active-status?publicId=${encodeURIComponent(ref.publicId)}&t=${encodeURIComponent(ref.trackingToken)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        if (res.status === 403 || res.status === 404) {
          clearActiveSessionOrder();
        }
        return;
      }
      const data = (await res.json()) as LiveOrderStatusPayload;
      setLive(data);

      if (TERMINAL_STATUSES.has(data.status)) {
        // Auto-close smoothly once completed until next order
        setExiting(true);
        window.setTimeout(() => {
          clearActiveSessionOrder();
          setLive(null);
          setOrderRef(null);
          setExiting(false);
        }, 550);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (!orderRef) return;
    void fetchStatus(orderRef);

    let es: EventSource | null = null;
    try {
      es = new EventSource(
        `/api/realtime/stream?channel=${encodeURIComponent(`order:${orderRef.publicId}`)}`
      );
      const onUpdate = () => {
        void fetchStatus(orderRef);
      };
      es.onmessage = onUpdate;
      es.addEventListener('order.status', onUpdate);
    } catch {
      // fallback polling handles updates
    }

    const intervalId = window.setInterval(() => {
      void fetchStatus(orderRef);
    }, 18000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchStatus(orderRef);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      if (es) es.close();
    };
  }, [orderRef, fetchStatus]);

  // Hide when no active incomplete order, dismissed for current view, or already on tracker page
  if (
    dismissed ||
    !orderRef ||
    !live ||
    live.status === 'PENDING_PAYMENT' ||
    TERMINAL_STATUSES.has(live.status)
  ) {
    return null;
  }
  if (pathname?.startsWith(`/order/${orderRef.publicId}`)) return null;

  const stageIdx = getStageIndex(live.status);

  // 4 stages ordered upside-down (top = final stage 4, bottom = stage 1 Received)
  const stagesUpsideDown = [
    {
      idx: 3,
      label: live.fulfilment === 'DELIVERY' ? 'Delivered' : 'Picked Up',
      icon: CheckCircle2,
    },
    {
      idx: 2,
      label: live.fulfilment === 'DELIVERY' ? 'On Way' : 'Ready',
      icon: live.fulfilment === 'DELIVERY' ? Truck : PackageCheck,
    },
    {
      idx: 1,
      label: 'Cooking',
      icon: Flame,
    },
    {
      idx: 0,
      label: 'Received',
      icon: CheckCircle2,
    },
  ];

  const trackerHref = `/order/${encodeURIComponent(orderRef.publicId)}?t=${encodeURIComponent(
    orderRef.trackingToken
  )}`;

  return (
    <div className="pointer-events-none fixed left-0 inset-y-0 z-40 flex items-center">
      <aside
        aria-label="Live active order status"
        className={cn(
          'pointer-events-auto transition-all duration-500 ease-out order-rail-slide-in',
          exiting ? '-translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        )}
      >
        <div className="flex flex-col w-[74px] sm:w-[82px] rounded-r-2xl border border-l-0 border-saffron/40 bg-char/95 p-1.5 shadow-2xl shadow-char/40 backdrop-blur-xs space-y-1.5">
          {/* Compact Order Number Header */}
          <Link
            href={trackerHref}
            className="flex flex-col items-center justify-center rounded-xl bg-char-soft/90 px-1 py-1.5 text-center border border-cream/10 hover:border-saffron/50 transition"
            title={`View live status for ${live.number}`}
          >
            <span className="inline-flex items-center gap-1 text-[8px] font-extrabold uppercase tracking-widest text-saffron">
              <span className="h-1.5 w-1.5 rounded-full bg-saffron animate-pulse" />
              Live
            </span>
            <span className="font-mono text-[10px] font-extrabold text-cream leading-tight mt-0.5 truncate max-w-full">
              {live.number}
            </span>
          </Link>

          {/* 4 Vertical Upside-Down Stage Blocks */}
          <div className="flex flex-col gap-1.5">
            {stagesUpsideDown.map((stage) => {
              const Icon = stage.icon;
              const isDone = stageIdx > stage.idx;
              const isCurrent = stageIdx === stage.idx;
              return (
                <Link
                  key={stage.idx}
                  href={trackerHref}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-center transition-all duration-300',
                    isCurrent
                      ? 'border-saffron bg-ember text-cream shadow-md shadow-ember/30 scale-[1.03]'
                      : isDone
                        ? 'border-herb/50 bg-herb text-cream'
                        : 'border-cream/10 bg-char-soft/60 text-cream/45 hover:text-cream/75'
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5 mb-1 shrink-0', isCurrent && 'animate-pulse')} />
                  <span className="text-[9px] font-extrabold uppercase tracking-tight leading-none">
                    {stage.label}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Small Close Button at the bottom of the last block (reappears on refresh until completed) */}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Close live order status bar"
            title="Hide for now (reappears on refresh until completed)"
            className="mx-auto flex h-6 w-full items-center justify-center gap-1 rounded-lg bg-char-soft/80 text-[10px] font-bold text-cream/70 hover:bg-chilli hover:text-cream transition cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </aside>
    </div>
  );
}
