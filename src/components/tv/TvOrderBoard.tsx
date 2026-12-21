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
  Flame,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  ShoppingBag,
  Sparkles,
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
  accentGradient: string;
  iconBoxClass: string;
  headerBgClass: string;
  countBadgeClass: string;
  icon: typeof UtensilsCrossed;
}

const COLUMNS: ColumnConfig[] = [
  {
    key: 'DINE_IN',
    title: 'DINE-IN',
    subtitle: 'Table Service',
    accentGradient: 'from-saffron via-amber-400 to-saffron',
    iconBoxClass: 'bg-saffron/20 text-amber-900 ring-1 ring-saffron/40',
    headerBgClass: 'bg-gradient-to-b from-amber-50/90 to-white/60',
    countBadgeClass: 'bg-saffron text-char shadow-xs',
    icon: UtensilsCrossed,
  },
  {
    key: 'ONLINE',
    title: 'ONLINE',
    subtitle: 'Web Delivery',
    accentGradient: 'from-sky-600 via-sky-500 to-cyan-500',
    iconBoxClass: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200',
    headerBgClass: 'bg-gradient-to-b from-sky-50/90 to-white/60',
    countBadgeClass: 'bg-sky-600 text-white shadow-xs',
    icon: Globe,
  },
  {
    key: 'PICKUP',
    title: 'PICKUP',
    subtitle: 'Counter Collection',
    accentGradient: 'from-ember via-orange-600 to-ember',
    iconBoxClass: 'bg-ember/12 text-ember ring-1 ring-ember/25',
    headerBgClass: 'bg-gradient-to-b from-orange-50/90 to-white/60',
    countBadgeClass: 'bg-ember text-cream shadow-xs',
    icon: ShoppingBag,
  },
  {
    key: 'EXTERNAL',
    title: 'UBER EATS & DOORDASH',
    subtitle: 'Delivery Partners',
    accentGradient: 'from-[#06C167] via-herb to-[#FF3008]',
    iconBoxClass: 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-200',
    headerBgClass: 'bg-gradient-to-b from-emerald-50/85 to-white/60',
    countBadgeClass: 'bg-herb text-white shadow-xs',
    icon: Bike,
  },
];

const SSE_HEARTBEAT_TIMEOUT_MS = 45_000;
const SNAPSHOT_POLL_INTERVAL_MS = 8_000;
const FAILURE_RELOAD_THRESHOLD_MS = 120_000;
const AUTO_ROTATE_INTERVAL_MS = 5_000;
const ROW_HEIGHT_PX = 66;
const ROW_GAP_PX = 8;
const BODY_PADDING_Y_PX = 24;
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
  cardClass: string;
  leftRailClass: string;
  isReady: boolean;
} {
  switch (status) {
    case 'READY':
      return {
        label: 'READY',
        pillClass:
          'bg-gradient-to-r from-herb to-emerald-600 text-white shadow-[0_3px_10px_rgba(47,125,74,0.28)]',
        cardClass:
          'border-herb/35 bg-gradient-to-r from-emerald-50/85 via-white to-white shadow-[0_3px_14px_rgba(47,125,74,0.09)]',
        leftRailClass: 'bg-herb',
        isReady: true,
      };
    case 'PREPARING':
      return {
        label: 'PREPARING',
        pillClass:
          'bg-gradient-to-r from-ember to-ember-dark text-cream shadow-[0_3px_10px_rgba(200,64,30,0.22)]',
        cardClass:
          'border-ember/25 bg-gradient-to-r from-orange-50/55 via-white to-white shadow-[0_2px_10px_rgba(28,20,18,0.05)]',
        leftRailClass: 'bg-ember',
        isReady: false,
      };
    case 'IN_KITCHEN':
      return {
        label: 'IN KITCHEN',
        pillClass: 'bg-saffron text-char shadow-xs',
        cardClass:
          'border-saffron/45 bg-white shadow-[0_2px_10px_rgba(28,20,18,0.04)]',
        leftRailClass: 'bg-saffron',
        isReady: false,
      };
    case 'PLACED':
    default:
      return {
        label: 'NEW',
        pillClass: 'bg-sky-600 text-white shadow-xs',
        cardClass:
          'border-sky-200 bg-white shadow-[0_2px_10px_rgba(28,20,18,0.04)]',
        leftRailClass: 'bg-sky-500',
        isReady: false,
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
      className={`relative flex shrink-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border pl-4 pr-3.5 transition-all duration-300 ${statusMeta.cardClass}`}
    >
      {/* Sculpted left status accent rail */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-2 left-1.5 w-1 rounded-full ${statusMeta.leftRailClass}`}
      />

      {/* Left: Order Number + Order Name ONLY */}
      <div className="min-w-0 flex-1 pl-1">
        <div className="flex items-center gap-2">
          <span
            data-testid="tv-order-number"
            className="truncate font-display text-[22px] leading-none font-black tracking-tight text-char tabular-nums"
          >
            {orderNumberLabel}
          </span>

          {columnKey === 'DINE_IN' && order.tableNumber && (
            <span className="shrink-0 rounded-md bg-saffron/25 px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-amber-950 uppercase ring-1 ring-saffron/50">
              T{order.tableNumber}
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'UBER_EATS' && (
            <span className="shrink-0 rounded-md bg-[#06C167] px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase shadow-2xs">
              UBER EATS
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'DOORDASH' && (
            <span className="shrink-0 rounded-md bg-[#FF3008] px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase shadow-2xs">
              DOORDASH
            </span>
          )}

          {columnKey === 'EXTERNAL' && extBrand === 'EXTERNAL' && (
            <span className="shrink-0 rounded-md bg-herb px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase">
              PARTNER
            </span>
          )}
        </div>

        <p
          data-testid="tv-order-name"
          className="mt-1 truncate text-[13px] leading-none font-semibold text-smoke"
        >
          {orderNameLabel}
        </p>
      </div>

      {/* Right: Live Status Pill ONLY */}
      <span
        data-testid="tv-order-status-pill"
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[11px] font-extrabold tracking-wider uppercase ${statusMeta.pillClass}`}
      >
        {statusMeta.isReady ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        ) : order.status === 'PREPARING' ? (
          <Flame className="h-3.5 w-3.5 shrink-0" />
        ) : null}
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
      const fit = Math.max(
        1,
        Math.floor((availableHeight + ROW_GAP_PX) / (ROW_HEIGHT_PX + ROW_GAP_PX))
      );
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
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] border border-border-warm/90 bg-white/75 shadow-[0_10px_30px_rgba(28,20,18,0.06)] backdrop-blur-md"
    >
      {/* Sculpted Column Header */}
      <div className={`relative shrink-0 border-b border-border-warm/80 px-4 py-3 ${col.headerBgClass}`}>
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${col.accentGradient}`}
        />

        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${col.iconBoxClass}`}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg leading-none font-black tracking-wide text-char uppercase lg:text-xl">
                {col.title}
              </h2>
              <p className="mt-1 font-mono text-[10px] font-semibold tracking-wider text-smoke uppercase">
                {col.subtitle}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex min-w-[2.25rem] shrink-0 items-center justify-center rounded-xl px-2.5 py-1 font-mono text-sm font-black tabular-nums ${col.countBadgeClass}`}
          >
            {orders.length}
          </span>
        </div>

        {/* Overflow Auto-Rotation Notification Pill (shown ONLY when column exceeds viewport capacity) */}
        {hasOverflow && (
          <div
            data-testid={`tv-column-overflow-${col.key}`}
            className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-ember/25 bg-white px-2.5 py-1.5 text-xs text-ember shadow-2xs"
          >
            <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold">
              <BellRing className="h-3.5 w-3.5 shrink-0 animate-pulse text-ember" />
              <Layers className="h-3.5 w-3.5 shrink-0 text-ember/75" />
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
                className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cream-deep text-char transition hover:bg-ember hover:text-cream active:scale-95 cursor-pointer"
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
                className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cream-deep text-char transition hover:bg-ember hover:text-cream active:scale-95 cursor-pointer"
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
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-gradient-to-b from-cream/40 to-cream-deep/25 px-3 py-3"
      >
        {visibleOrders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-border-warm/90 bg-white/55 px-5 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-cream-deep/80 text-smoke/70 shadow-inner">
              <Icon className="h-5 w-5" />
            </div>
            <p className="font-display text-base font-extrabold tracking-wider text-char/55 uppercase">
              All Caught Up
            </p>
            <p className="mt-1 font-mono text-[11px] text-smoke/70">
              No active orders · Updates live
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

  const allOrders = [
    ...data.columns.DINE_IN,
    ...data.columns.ONLINE,
    ...data.columns.PICKUP,
    ...data.columns.EXTERNAL,
  ];
  const readyCount = allOrders.filter((o) => o.status === 'READY').length;
  const preparingCount = allOrders.length - readyCount;
  const isReconnecting = pollFailing || !sseConnected;

  return (
    <div
      data-testid="tv-board-root"
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#FAF2E6] text-char select-none"
    >
      {/* Subtle ambient warm hospitality glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 12% 0%, rgba(244,166,42,0.16), transparent 36%), radial-gradient(circle at 88% 100%, rgba(200,64,30,0.11), transparent 38%), radial-gradient(circle at 50% 50%, rgba(255,255,255,0.45), transparent 65%)',
        }}
      />

      {/* Signature Brand Hairline */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full shrink-0 bg-gradient-to-r from-ember via-saffron to-herb"
      />

      {/* Executive Branded Top Bar */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-warm/80 bg-white/90 px-5 py-2.5 shadow-[0_4px_20px_rgba(28,20,18,0.04)] backdrop-blur-md lg:px-7">
        <div className="flex items-center gap-3.5">
          <div className="flex items-center justify-center rounded-2xl bg-cream px-2.5 py-1 ring-1 ring-border-warm/80 shadow-2xs">
            <Image
              src="/images/logo-transparent.png"
              alt={`${data.store.name} logo`}
              width={84}
              height={55}
              sizes="84px"
              priority
              className="h-10 w-auto shrink-0 object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl leading-none font-black tracking-wide text-char uppercase">
                {data.store.name}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-ember/10 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-ember uppercase ring-1 ring-ember/20">
                <Sparkles className="h-3 w-3" />
                {data.deviceName}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] font-medium text-smoke">
              Live Order Status Board · 100% Halal Freshly Crafted
            </p>
          </div>
        </div>

        {/* Live Summary Chips + Clock */}
        <div className="flex items-center gap-2.5">
          {/* Ready Counter */}
          <div className="hidden items-center gap-1.5 rounded-xl border border-herb/30 bg-emerald-50/90 px-3 py-1.5 font-mono text-xs font-extrabold text-herb sm:inline-flex">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span className="tabular-nums">{readyCount}</span>
            <span className="font-semibold uppercase">Ready</span>
          </div>

          {/* Preparing Counter */}
          <div className="hidden items-center gap-1.5 rounded-xl border border-ember/25 bg-orange-50/90 px-3 py-1.5 font-mono text-xs font-extrabold text-ember sm:inline-flex">
            <Flame className="h-3.5 w-3.5" />
            <span className="tabular-nums">{preparingCount}</span>
            <span className="font-semibold uppercase">In Progress</span>
          </div>

          {/* Connection Status */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs font-bold ${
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

          {/* Espresso Digital Clock */}
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-char px-3.5 py-1.5 font-mono text-sm font-bold text-cream shadow-xs tabular-nums">
            <Clock className="h-4 w-4 text-saffron" />
            <span>{formatClock(nowMs, data.store.timezone)}</span>
          </div>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex rounded-xl border border-border-warm bg-white p-2 text-char shadow-2xs transition hover:bg-cream-deep cursor-pointer"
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
          className="relative z-10 flex shrink-0 items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-1 font-mono text-xs font-semibold text-amber-900"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>Reconnecting… Displaying last synced orders while retrying automatically.</span>
        </div>
      )}

      {/* 4-Column Viewport-Locked Responsive Grid */}
      <main className="relative z-10 min-h-0 flex-1 overflow-hidden p-3.5 lg:p-5">
        <div className="grid h-full min-h-0 grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4 lg:gap-4">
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
