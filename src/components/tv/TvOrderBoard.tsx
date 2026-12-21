'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  BellRing,
  Bike,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  ShoppingBag,
  UtensilsCrossed,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  getExternalPlatformBrand,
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
    headerBg: 'border-border-warm bg-saffron/15',
    badgeBg: 'bg-saffron text-char',
    icon: UtensilsCrossed,
  },
  {
    key: 'ONLINE',
    title: 'ONLINE',
    subtitle: 'Web Delivery',
    accentBar: 'bg-sky-600',
    headerBg: 'border-border-warm bg-sky-50',
    badgeBg: 'bg-sky-600 text-white',
    icon: Globe,
  },
  {
    key: 'PICKUP',
    title: 'PICKUP',
    subtitle: 'Counter Collection',
    accentBar: 'bg-ember',
    headerBg: 'border-border-warm bg-ember/10',
    badgeBg: 'bg-ember text-cream',
    icon: ShoppingBag,
  },
  {
    key: 'EXTERNAL',
    title: 'UBER EATS & DOORDASH',
    subtitle: 'Delivery Partners',
    accentBar: 'bg-herb',
    headerBg: 'border-border-warm bg-herb/10',
    badgeBg: 'bg-herb text-white',
    icon: Bike,
  },
];

const SSE_HEARTBEAT_TIMEOUT_MS = 45_000;
const SNAPSHOT_POLL_INTERVAL_MS = 8_000;
const FAILURE_RELOAD_THRESHOLD_MS = 120_000;
const AUTO_ROTATE_INTERVAL_MS = 5_000;
const ROW_HEIGHT_PX = 64;
const ROW_GAP_PX = 8;
const BODY_PADDING_Y_PX = 20;
const SSE_ORDER_EVENTS = [
  'order.created',
  'order.updated',
  'order.ready',
  'order.paid',
  'order.cancelled',
  'order.fired',
] as const;

function getStatusMeta(status: string): {
  label: string;
  pillClass: string;
  cardBorderClass: string;
} {
  switch (status) {
    case 'READY':
      return {
        label: 'READY',
        pillClass: 'bg-herb text-white shadow-xs',
        cardBorderClass: 'border-herb/45 bg-emerald-50/70',
      };
    case 'PREPARING':
      return {
        label: 'PREPARING',
        pillClass: 'bg-ember text-cream shadow-xs',
        cardBorderClass: 'border-ember/35 bg-white',
      };
    case 'IN_KITCHEN':
      return {
        label: 'IN KITCHEN',
        pillClass: 'bg-saffron text-char shadow-xs',
        cardBorderClass: 'border-saffron/55 bg-white',
      };
    case 'PLACED':
    default:
      return {
        label: 'NEW',
        pillClass: 'bg-sky-600 text-white shadow-xs',
        cardBorderClass: 'border-sky-300 bg-white',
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

function TvCompactOrderRow({
  order,
  columnKey,
}: {
  order: TvOrderDTO;
  columnKey: TvColumnKey;
}) {
  const statusMeta = getStatusMeta(order.status);
  const extBrand = columnKey === 'EXTERNAL' ? getExternalPlatformBrand(order) : null;

  const orderNumberLabel =
    columnKey === 'EXTERNAL' && order.externalDisplayId
      ? order.externalDisplayId
      : order.number;

  const orderNameLabel = order.customerName?.trim() || 'Walk-in';

  return (
    <article
      data-testid="tv-order-card"
      data-order-number={order.number}
      data-order-status={order.status}
      style={{ height: `${ROW_HEIGHT_PX}px` }}
      className={`flex shrink-0 items-center justify-between gap-3 overflow-hidden rounded-xl border px-3.5 shadow-2xs transition-colors ${statusMeta.cardBorderClass}`}
    >
      {/* Left: Order Number + Order Name ONLY */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            data-testid="tv-order-number"
            className="truncate font-display text-xl leading-none font-extrabold tracking-tight text-char tabular-nums"
          >
            {orderNumberLabel}
          </span>

          {columnKey === 'DINE_IN' && order.tableNumber && (
            <span className="shrink-0 rounded bg-saffron px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-char">
              T{order.tableNumber}
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'UBER_EATS' && (
            <span className="shrink-0 rounded bg-[#06C167] px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white">
              UBER EATS
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'DOORDASH' && (
            <span className="shrink-0 rounded bg-[#FF3008] px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white">
              DOORDASH
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'EXTERNAL' && (
            <span className="shrink-0 rounded bg-herb px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white">
              PARTNER
            </span>
          )}
        </div>

        <p
          data-testid="tv-order-name"
          className="mt-1 truncate text-sm leading-none font-semibold text-smoke"
        >
          {orderNameLabel}
        </p>
      </div>

      {/* Right: Live Status Pill ONLY */}
      <span
        data-testid="tv-order-status-pill"
        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 font-mono text-xs font-extrabold tracking-wider uppercase ${statusMeta.pillClass}`}
      >
        {order.status === 'READY' && <CheckCircle2 className="h-3.5 w-3.5" />}
        {statusMeta.label}
      </span>
    </article>
  );
}

function TvOrderColumn({
  col,
  orders,
}: {
  col: ColumnConfig;
  orders: TvOrderDTO[];
}) {
  const Icon = col.icon;
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [pageSize, setPageSize] = useState<number>(12);
  const [pageIndex, setPageIndex] = useState<number>(0);

  // Dynamically measure how many fixed-height rows fit inside the column without overflow
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;

    const recalc = () => {
      const availableHeight = Math.max(0, el.clientHeight - BODY_PADDING_Y_PX);
      const fit = Math.max(1, Math.floor((availableHeight + ROW_GAP_PX) / (ROW_HEIGHT_PX + ROW_GAP_PX)));
      setPageSize(fit);
    };

    recalc();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(recalc);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
  }, []);

  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize));
  const safePageIndex = pageIndex % totalPages;

  // Reset pageIndex when orders shrink so we never sit on an empty page
  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(0);
    }
  }, [pageIndex, totalPages]);

  // Auto-rotate overflowing column every 5 seconds
  useEffect(() => {
    if (totalPages <= 1) return;
    const id = setInterval(() => {
      setPageIndex((prev) => (prev + 1) % totalPages);
    }, AUTO_ROTATE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [totalPages]);

  const startIdx = safePageIndex * pageSize;
  const visibleOrders = orders.slice(startIdx, startIdx + pageSize);
  const overflowCount = Math.max(0, orders.length - pageSize);
  const hasOverflow = totalPages > 1;

  return (
    <section
      data-testid={`tv-column-${col.key}`}
      data-page-index={safePageIndex}
      data-total-pages={totalPages}
      aria-label={col.title}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border-warm bg-cream-deep/65 shadow-sm"
    >
      {/* Column Header */}
      <div className={`relative shrink-0 border-b px-3.5 py-2.5 ${col.headerBg}`}>
        <div className={`absolute inset-x-0 top-0 h-1.5 ${col.accentBar}`} />

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Icon className="h-5 w-5 shrink-0 text-char" />
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg leading-none font-extrabold tracking-wide text-char uppercase lg:text-xl">
                {col.title}
              </h2>
              <p className="mt-0.5 font-mono text-[10px] text-smoke">
                {col.subtitle}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex min-w-[2rem] shrink-0 items-center justify-center rounded-lg px-2 py-1 font-mono text-sm font-extrabold tabular-nums shadow-2xs ${col.badgeBg}`}
          >
            {orders.length}
          </span>
        </div>

        {/* Overflow Auto-Rotation Notification Bar (shown ONLY when column exceeds viewport capacity) */}
        {hasOverflow && (
          <div
            data-testid={`tv-column-overflow-${col.key}`}
            className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-ember/30 bg-white/90 px-2.5 py-1.5 text-xs text-ember shadow-2xs"
          >
            <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold">
              <BellRing className="h-3.5 w-3.5 shrink-0 animate-pulse text-ember" />
              <Layers className="h-3.5 w-3.5 shrink-0 text-ember/80" />
              <span className="truncate">
                +{overflowCount} more · Page {safePageIndex + 1}/{totalPages} · Auto 5s
              </span>
            </div>

            {/* Touch-friendly manual page controls */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label={`Previous ${col.title} page`}
                onClick={() => setPageIndex((prev) => (prev - 1 + totalPages) % totalPages)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-cream-deep text-char transition hover:bg-ember hover:text-cream active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-1 px-0.5">
                {Array.from({ length: totalPages }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to ${col.title} page ${idx + 1}`}
                    onClick={() => setPageIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === safePageIndex
                        ? 'w-4 bg-ember'
                        : 'w-2 bg-border-warm hover:bg-ember/50'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label={`Next ${col.title} page`}
                onClick={() => setPageIndex((prev) => (prev + 1) % totalPages)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-cream-deep text-char transition hover:bg-ember hover:text-cream active:scale-95 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Column Body (Strictly locked inside viewport — zero scroll drag-out) */}
      <div
        ref={bodyRef}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 py-2.5"
      >
        {visibleOrders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border-warm bg-cream/60 px-4 text-center">
            <p className="font-display text-base font-bold tracking-wide text-smoke/70 uppercase">
              No Active Orders
            </p>
            <p className="mt-1 font-mono text-[11px] text-smoke/60">
              Updates automatically
            </p>
          </div>
        ) : (
          visibleOrders.map((order) => (
            <TvCompactOrderRow
              key={order.id}
              order={order}
              columnKey={col.key}
            />
          ))
        )}
      </div>
    </section>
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

  // Live clock tick every 1 second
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
    <div
      data-testid="tv-board-root"
      className="flex h-screen w-screen flex-col overflow-hidden bg-cream text-char select-none"
    >
      {/* Top Bar — Branded Star Kebab Storefront Theme */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-warm bg-white/95 px-4 py-2.5 shadow-2xs backdrop-blur-md lg:px-6">
        <div className="flex items-center gap-3">
          <Image
            src="/images/logo-transparent.png"
            alt={`${data.store.name} logo`}
            width={76}
            height={50}
            sizes="76px"
            priority
            className="h-10 w-auto shrink-0 object-contain"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl leading-none font-extrabold tracking-wide text-char uppercase lg:text-2xl">
                {data.store.name}
              </h1>
              <span className="rounded-md bg-ember/10 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-ember uppercase">
                {data.deviceName}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-smoke">
              Live Order Status · {data.counts.total}{' '}
              {data.counts.total === 1 ? 'Active Order' : 'Active Orders'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Connection Status */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold ${
              !isReconnecting
                ? 'border-herb/35 bg-herb/10 text-herb'
                : 'border-amber-400/60 bg-amber-50 text-amber-800'
            }`}
          >
            {!isReconnecting ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-herb" />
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
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-3 py-1.5 font-mono text-sm font-bold text-char tabular-nums">
            <Clock className="h-4 w-4 text-ember" />
            <span>{formatClock(nowMs, data.store.timezone)}</span>
          </div>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex rounded-xl border border-border-warm bg-cream p-2 text-char transition hover:bg-cream-deep cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Non-intrusive Reconnecting Banner */}
      {pollFailing && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-1 font-mono text-xs font-semibold text-amber-900"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>Reconnecting… Displaying last synced orders while retrying automatically.</span>
        </div>
      )}

      {/* 4-Column Viewport-Locked Responsive Grid */}
      <main className="min-h-0 flex-1 overflow-hidden p-3 lg:p-4">
        <div className="grid h-full min-h-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <TvOrderColumn
              key={col.key}
              col={col}
              orders={data.columns[col.key]}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
