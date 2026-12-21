'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  Globe,
  Maximize2,
  Minimize2,
  ShoppingBag,
  Tv,
  UtensilsCrossed,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  getExternalPlatformBrand,
  truncateOrderItems,
  type TvBoardData,
  type TvColumnKey,
  type TvOrderDTO,
} from '@/modules/tv/board-helpers';

interface TvOrderBoardProps {
  token: string;
  initialHash: string;
  initialData: TvBoardData;
}

interface ColumnConfig {
  key: TvColumnKey;
  title: string;
  subtitle: string;
  accentBar: string;
  headerBg: string;
  badgeBg: string;
  icon: typeof UtensilsCrossed;
}

const COLUMNS: ColumnConfig[] = [
  {
    key: 'DINE_IN',
    title: 'DINE-IN',
    subtitle: 'Table Service',
    accentBar: 'bg-saffron',
    headerBg: 'border-saffron/30 bg-saffron/10',
    badgeBg: 'bg-saffron text-char',
    icon: UtensilsCrossed,
  },
  {
    key: 'ONLINE',
    title: 'ONLINE',
    subtitle: 'Web Delivery',
    accentBar: 'bg-sky-400',
    headerBg: 'border-sky-400/30 bg-sky-500/10',
    badgeBg: 'bg-sky-400 text-slate-950',
    icon: Globe,
  },
  {
    key: 'PICKUP',
    title: 'PICKUP',
    subtitle: 'Counter Collection',
    accentBar: 'bg-ember',
    headerBg: 'border-ember/40 bg-ember/15',
    badgeBg: 'bg-ember text-white',
    icon: ShoppingBag,
  },
  {
    key: 'EXTERNAL',
    title: 'UBER EATS & DOORDASH',
    subtitle: 'Delivery Partners',
    accentBar: 'bg-[#06C167]',
    headerBg: 'border-emerald-400/30 bg-emerald-500/10',
    badgeBg: 'bg-[#06C167] text-white',
    icon: Bike,
  },
];

const SSE_HEARTBEAT_TIMEOUT_MS = 45_000;
const SNAPSHOT_POLL_INTERVAL_MS = 8_000;
const FAILURE_RELOAD_THRESHOLD_MS = 120_000;
const SSE_ORDER_EVENTS = [
  'order.created',
  'order.updated',
  'order.ready',
  'order.paid',
  'order.cancelled',
  'order.fired',
] as const;

function getElapsedMinutes(isoDate: string, nowMs: number): number {
  const diff = Math.max(0, nowMs - new Date(isoDate).getTime());
  return Math.floor(diff / 60_000);
}

function getAgeBadgeClasses(minutes: number): string {
  if (minutes >= 20) {
    return 'border-red-500/50 bg-red-500/25 text-red-200';
  }
  if (minutes >= 10) {
    return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
  }
  return 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200';
}

function getStatusMeta(status: string): {
  label: string;
  stripClass: string;
  cardBorderClass: string;
} {
  switch (status) {
    case 'READY':
      return {
        label: 'READY',
        stripClass: 'bg-[#06C167] text-white',
        cardBorderClass: 'border-emerald-500/60 bg-[#14221B]',
      };
    case 'PREPARING':
      return {
        label: 'PREPARING',
        stripClass: 'bg-ember text-white',
        cardBorderClass: 'border-ember/45 bg-[#1D1513]',
      };
    case 'IN_KITCHEN':
      return {
        label: 'IN KITCHEN',
        stripClass: 'bg-amber-500 text-char',
        cardBorderClass: 'border-amber-500/40 bg-[#1C1612]',
      };
    case 'PLACED':
    default:
      return {
        label: 'NEW',
        stripClass: 'bg-sky-500 text-white',
        cardBorderClass: 'border-sky-400/40 bg-[#151A22]',
      };
  }
}

function formatClock(nowMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-AU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone,
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs).toLocaleTimeString('en-AU');
  }
}

function msUntilNext4Am(): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(4, 0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime() - now.getTime();
}

function TvOrderCard({
  order,
  columnKey,
  nowMs,
}: {
  order: TvOrderDTO;
  columnKey: TvColumnKey;
  nowMs: number;
}) {
  const ageMinutes = getElapsedMinutes(order.sentToKitchenAt ?? order.createdAt, nowMs);
  const { visible, overflowLabel } = truncateOrderItems(order.items, 3);
  const statusMeta = getStatusMeta(order.status);
  const extBrand = columnKey === 'EXTERNAL' ? getExternalPlatformBrand(order) : null;

  const primaryHeadline =
    columnKey === 'EXTERNAL' && order.externalDisplayId
      ? order.externalDisplayId
      : order.number;

  return (
    <article
      data-testid="tv-order-card"
      data-order-number={order.number}
      data-order-status={order.status}
      className={`flex h-[210px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border shadow-lg transition-colors ${statusMeta.cardBorderClass}`}
    >
      {/* 1. Card Header */}
      <div className="flex items-start justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-2xl leading-none font-extrabold tracking-tight text-white tabular-nums">
              {primaryHeadline}
            </span>

            {columnKey === 'DINE_IN' && (
              <span className="shrink-0 rounded-md bg-saffron px-2 py-0.5 font-mono text-xs font-bold uppercase text-char">
                {order.tableNumber ? `Table ${order.tableNumber}` : 'Dine-In'}
              </span>
            )}

            {columnKey === 'ONLINE' && (
              <span className="shrink-0 rounded-md bg-sky-500/25 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-sky-200 ring-1 ring-sky-400/40">
                Online Delivery
              </span>
            )}

            {columnKey === 'PICKUP' && (
              <span className="shrink-0 rounded-md bg-ember/30 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-orange-200 ring-1 ring-ember/50">
                Pickup
              </span>
            )}

            {columnKey === 'EXTERNAL' && extBrand === 'UBER_EATS' && (
              <span className="shrink-0 rounded-md bg-[#06C167] px-2 py-0.5 font-mono text-[11px] font-extrabold uppercase tracking-wide text-white">
                UBER EATS
              </span>
            )}

            {columnKey === 'EXTERNAL' && extBrand === 'DOORDASH' && (
              <span className="shrink-0 rounded-md bg-[#FF3008] px-2 py-0.5 font-mono text-[11px] font-extrabold uppercase tracking-wide text-white">
                DOORDASH
              </span>
            )}

            {columnKey === 'EXTERNAL' && extBrand === 'EXTERNAL' && (
              <span className="shrink-0 rounded-md bg-emerald-600 px-2 py-0.5 font-mono text-[11px] font-extrabold uppercase tracking-wide text-white">
                PARTNER
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-xs text-cream/70">
            <span className="truncate font-medium">{order.customerName || 'Walk-in'}</span>
            {columnKey === 'EXTERNAL' && order.externalDisplayId && (
              <span className="shrink-0 font-mono text-[11px] text-cream/50">
                {order.number}
              </span>
            )}
          </div>
        </div>

        <span
          className={`shrink-0 rounded-lg border px-2 py-1 font-mono text-xs font-bold tabular-nums ${getAgeBadgeClasses(ageMinutes)}`}
        >
          {ageMinutes < 1 ? '<1m' : `${ageMinutes}m`}
        </span>
      </div>

      {/* 2. Fixed-Height Compact Items Body (max 3 items + continuation ellipsis) */}
      <div className="flex-1 overflow-hidden px-3.5 py-2">
        <ul className="space-y-1">
          {visible.map((item) => (
            <li
              key={item.id}
              className="flex items-baseline gap-1.5 text-sm leading-tight text-cream/95"
            >
              <span className="shrink-0 font-mono text-xs font-bold text-saffron tabular-nums">
                {item.quantity}×
              </span>
              <span className="truncate font-medium">
                {item.productName}
                {item.variantName &&
                item.variantName.toLowerCase() !== 'regular' &&
                item.variantName.toLowerCase() !== 'standard'
                  ? ` · ${item.variantName}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
        {overflowLabel && (
          <p
            data-testid="tv-order-overflow"
            className="mt-1 truncate font-mono text-xs font-semibold text-saffron/90"
          >
            {overflowLabel}
          </p>
        )}
      </div>

      {/* 3. Live Status Footer + Station Progress Pills */}
      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black/35 px-3 py-2">
        <span
          data-testid="tv-order-status-pill"
          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-extrabold tracking-wider uppercase ${statusMeta.stripClass}`}
        >
          {order.status === 'READY' && <CheckCircle2 className="h-3.5 w-3.5" />}
          {statusMeta.label}
        </span>

        {order.tickets.length > 0 && (
          <div className="flex min-w-0 items-center justify-end gap-1 overflow-hidden">
            {order.tickets.slice(0, 3).map((ticket) => {
              const isReady = ticket.status === 'READY';
              const isPrep = ticket.status === 'PREPARING';
              const pillClass = isReady
                ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                : isPrep
                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-white/5 text-cream/70';

              return (
                <span
                  key={ticket.id}
                  className={`inline-flex max-w-[92px] items-center gap-1 truncate rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${pillClass}`}
                  title={`${ticket.stationName}: ${ticket.status}`}
                >
                  <span className="truncate">{ticket.stationName}</span>
                  <span aria-hidden="true">{isReady ? '✓' : isPrep ? '⏳' : '•'}</span>
                </span>
              );
            })}
            {order.tickets.length > 3 && (
              <span className="font-mono text-[10px] text-cream/60">
                +{order.tickets.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function TvOrderBoard({
  token,
  initialHash,
  initialData,
}: TvOrderBoardProps) {
  const [data, setData] = useState<TvBoardData>(initialData);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [pollFailing, setPollFailing] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const hashRef = useRef<string>(initialHash);
  const inFlightRef = useRef<boolean>(false);
  const firstFailureAtRef = useRef<number | null>(null);
  const lastSseActivityRef = useRef<number>(Date.now());

  // Live clock + elapsed age tick every 1 second
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);

  // Layer 2 & SSE-triggered silent snapshot fetcher
  const fetchSnapshot = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    try {
      const res = await fetch(
        `/api/tv/orders/snapshot?token=${encodeURIComponent(token)}`,
        {
          method: 'GET',
          cache: 'no-store',
        }
      );

      if (!res.ok) {
        throw new Error(`Snapshot HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        ok?: boolean;
        hash?: string;
        data?: TvBoardData;
      };

      if (!json.ok || !json.data || !json.hash) {
        throw new Error('Malformed snapshot response');
      }

      firstFailureAtRef.current = null;
      setPollFailing(false);

      if (json.hash !== hashRef.current) {
        hashRef.current = json.hash;
        setData(json.data);
      }
    } catch {
      const now = Date.now();
      if (firstFailureAtRef.current === null) {
        firstFailureAtRef.current = now;
      }
      setPollFailing(true);

      // Layer 3: auto reload after 2 minutes of consecutive fetch failures
      if (now - firstFailureAtRef.current >= FAILURE_RELOAD_THRESHOLD_MS) {
        window.location.reload();
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [token]);

  // Layer 1: EventSource SSE + 45s heartbeat watchdog + exponential backoff reconnect
  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let disposed = false;

    const scheduleReconnect = () => {
      if (disposed) return;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      const delayMs = Math.min(30_000, 1_000 * Math.pow(2, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        connect();
      }, delayMs);
    };

    const connect = () => {
      if (disposed) return;
      if (es) {
        es.close();
        es = null;
      }

      const url = `/api/realtime/stream?tvToken=${encodeURIComponent(token)}`;
      const nextEs = new EventSource(url);
      es = nextEs;
      lastSseActivityRef.current = Date.now();

      const markAlive = () => {
        lastSseActivityRef.current = Date.now();
        attempt = 0;
        setSseConnected(true);
      };

      const onOrderEvent = () => {
        markAlive();
        void fetchSnapshot();
      };

      nextEs.addEventListener('connected', markAlive);
      nextEs.addEventListener('ping', markAlive);
      for (const evt of SSE_ORDER_EVENTS) {
        nextEs.addEventListener(evt, onOrderEvent);
      }

      nextEs.onerror = () => {
        setSseConnected(false);
        nextEs.close();
        if (es === nextEs) {
          es = null;
        }
        scheduleReconnect();
      };
    };

    connect();

    // 45s heartbeat watchdog
    const watchdog = setInterval(() => {
      if (disposed) return;
      if (Date.now() - lastSseActivityRef.current > SSE_HEARTBEAT_TIMEOUT_MS) {
        setSseConnected(false);
        if (es) {
          es.close();
          es = null;
        }
        scheduleReconnect();
      }
    }, 10_000);

    return () => {
      disposed = true;
      clearInterval(watchdog);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (es) es.close();
    };
  }, [token, fetchSnapshot]);

  // Layer 2: 8-second silent snapshot poll
  useEffect(() => {
    const id = setInterval(() => {
      void fetchSnapshot();
    }, SNAPSHOT_POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchSnapshot]);

  // Layer 3: Screen Wake Lock + daily 04:00 AM reload
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !disposed) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock not supported or blocked in current browser context
      }
    };

    void requestWakeLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
        void fetchSnapshot();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const reloadTimer = setTimeout(() => {
      window.location.reload();
    }, msUntilNext4Am());

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimeout(reloadTimer);
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, [fetchSnapshot]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen rejection
    }
  };

  const isReconnecting = pollFailing || !sseConnected;

  return (
    <div className="flex min-h-screen flex-col bg-[#0F0B0A] text-cream selection:bg-saffron/30">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#17110F]/95 px-4 py-3 backdrop-blur-md lg:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ember text-white shadow-md shadow-ember/30">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl leading-none font-extrabold tracking-wide text-white uppercase">
                {data.store.name}
              </h1>
              <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-saffron uppercase">
                {data.deviceName}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-xs text-cream/60">
              Live 4-Column Order Board · {data.counts.total}{' '}
              {data.counts.total === 1 ? 'Active Order' : 'Active Orders'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Connection Status */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold ${
              !isReconnecting
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {!isReconnecting ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                <Wifi className="h-3.5 w-3.5" />
                <span>LIVE</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span>Reconnecting…</span>
              </>
            )}
          </div>

          {/* Digital Clock */}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-sm font-bold text-cream tabular-nums">
            <Clock className="h-4 w-4 text-saffron" />
            <span>{formatClock(nowMs, data.store.timezone)}</span>
          </div>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden rounded-xl border border-white/10 bg-white/5 p-2 text-cream/80 transition hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Non-intrusive Reconnecting Banner (shown when poll fails) */}
      {pollFailing && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-1.5 font-mono text-xs font-semibold text-amber-200"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>Reconnecting… Displaying last synced orders while retrying automatically.</span>
        </div>
      )}

      {/* 4-Column Responsive Order Grid */}
      <main className="flex-1 p-4 lg:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const Icon = col.icon;
            const colOrders = data.columns[col.key];

            return (
              <section
                key={col.key}
                data-testid={`tv-column-${col.key}`}
                aria-label={col.title}
                className="flex min-h-[calc(100vh-110px)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#16100E]"
              >
                {/* Column Header */}
                <div className={`relative border-b px-4 py-3 ${col.headerBg}`}>
                  <div className={`absolute inset-x-0 top-0 h-1 ${col.accentBar}`} />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon className="h-5 w-5 shrink-0 text-white" />
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-xl leading-none font-extrabold tracking-wide text-white uppercase">
                          {col.title}
                        </h2>
                        <p className="mt-0.5 font-mono text-[11px] text-cream/65">
                          {col.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex min-w-[2rem] shrink-0 items-center justify-center rounded-lg px-2 py-1 font-mono text-sm font-extrabold tabular-nums ${col.badgeBg}`}
                    >
                      {colOrders.length}
                    </span>
                  </div>
                </div>

                {/* Column Cards */}
                <div className="flex flex-1 flex-col gap-3 p-3">
                  {colOrders.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-12 text-center">
                      <p className="font-display text-lg font-bold tracking-wide text-cream/40 uppercase">
                        No Active Orders
                      </p>
                      <p className="mt-1 font-mono text-xs text-cream/30">
                        New orders appear automatically
                      </p>
                    </div>
                  ) : (
                    colOrders.map((order) => (
                      <TvOrderCard
                        key={order.id}
                        order={order}
                        columnKey={col.key}
                        nowMs={nowMs}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
