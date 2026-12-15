'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CheckCircle2,
  Flame,
  PackageCheck,
  Truck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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

export function FloatingOrderTracker() {
  const pathname = usePathname();
  const [orderRef, setOrderRef] = useState<ActiveSessionOrderRef | null>(null);
  const [live, setLive] = useState<LiveOrderStatusPayload | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [exiting, setExiting] = useState(false);

  // Sync from sessionStorage on mount & custom event
  useEffect(() => {
    const sync = () => {
      const ref = getActiveSessionOrder();
      setOrderRef(ref);
      if (!ref) setLive(null);
    };
    sync();
    window.addEventListener(ACTIVE_ORDER_EVENT, sync);
    return () => window.removeEventListener(ACTIVE_ORDER_EVENT, sync);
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
        // Show completed stage briefly, then smoothly animate out & clear
        window.setTimeout(() => {
          setExiting(true);
          window.setTimeout(() => {
            clearActiveSessionOrder();
            setLive(null);
            setExiting(false);
          }, 550);
        }, 2600);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (!orderRef) return;
    void fetchStatus(orderRef);

    // Lightweight SSE listener + 18s visibility-aware fallback poll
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

  // Don't show if no active order or already on the full order tracker page or pending unpaid
  if (!orderRef || !live || live.status === 'PENDING_PAYMENT') return null;
  if (pathname?.startsWith(`/order/${orderRef.publicId}`)) return null;

  const stageIdx = getStageIndex(live.status);
  const progressPct = Math.min(100, Math.round(((stageIdx + 1) / 4) * 100));

  const stages = [
    { label: 'Received', icon: CheckCircle2 },
    { label: 'Cooking', icon: Flame },
    {
      label: live.fulfilment === 'DELIVERY' ? 'On Way' : 'Ready',
      icon: live.fulfilment === 'DELIVERY' ? Truck : PackageCheck,
    },
    {
      label: live.fulfilment === 'DELIVERY' ? 'Delivered' : 'Picked Up',
      icon: CheckCircle2,
    },
  ];

  const trackerHref = `/order/${encodeURIComponent(orderRef.publicId)}?t=${encodeURIComponent(
    orderRef.trackingToken
  )}`;

  return (
    <aside
      aria-label="Live active order status"
      className={cn(
        'fixed left-3 sm:left-4 bottom-20 sm:bottom-6 z-30 transition-all duration-500 ease-out',
        exiting ? '-translate-x-[120%] opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
      )}
    >
      {collapsed ? (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 rounded-2xl border border-saffron/45 bg-char/95 px-3 py-2.5 text-xs font-bold text-cream shadow-xl backdrop-blur-xs hover:border-saffron transition cursor-pointer"
          aria-label="Expand live order status"
        >
          <span className="h-2 w-2 rounded-full bg-saffron animate-pulse" />
          <span className="font-mono text-saffron">{live.number}</span>
          <ChevronRight className="h-3.5 w-3.5 text-cream/75" />
        </button>
      ) : (
        <div className="w-[232px] sm:w-[252px] space-y-1.5">
          {/* Header mini-card */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-saffron/35 bg-char/95 px-3 py-2 text-cream shadow-xl backdrop-blur-xs">
            <Link href={trackerHref} className="min-w-0 flex items-center gap-2 group">
              <span className="h-2 w-2 shrink-0 rounded-full bg-saffron animate-pulse" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-saffron leading-none">
                  Live Order
                </p>
                <p className="font-mono text-xs font-extrabold text-cream truncate mt-0.5 group-hover:text-saffron transition">
                  {live.number}
                </p>
              </div>
            </Link>
            <div className="flex items-center gap-1">
              <Link
                href={trackerHref}
                aria-label="Open full live tracker"
                className="rounded-lg p-1 text-cream/70 hover:bg-char-soft hover:text-saffron transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Minimize order status"
                className="rounded-lg p-1 text-cream/70 hover:bg-char-soft hover:text-cream transition cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Animated Progress Bar Card */}
          <div className="rounded-xl border border-border-warm bg-cream/95 px-3 py-2 shadow-md backdrop-blur-xs">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-smoke mb-1.5">
              <span>{live.status.replaceAll('_', ' ')}</span>
              <span className="font-mono text-ember tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-warm/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-ember to-saffron transition-all duration-700 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* 4 Independent Stage Mini-Cards */}
          <div className="grid grid-cols-4 gap-1.5">
            {stages.map((stage, idx) => {
              const Icon = stage.icon;
              const isDone = stageIdx > idx || (stageIdx === 3 && idx === 3);
              const isCurrent = stageIdx === idx && stageIdx < 3;
              return (
                <Link
                  key={stage.label}
                  href={trackerHref}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-center shadow-sm transition-all duration-300',
                    isCurrent
                      ? 'border-saffron bg-char text-saffron ring-1 ring-saffron/40 scale-[1.03]'
                      : isDone
                        ? 'border-herb/45 bg-herb text-cream'
                        : 'border-border-warm bg-white/95 text-smoke/65'
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5 mb-1', isCurrent && 'animate-pulse')} />
                  <span className="text-[9px] font-bold uppercase tracking-tight leading-none">
                    {stage.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
