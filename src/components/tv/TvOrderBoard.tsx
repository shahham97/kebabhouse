'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandLogoAnimated } from '@/components/BrandLogoAnimated';
import {
  BellRing,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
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
  topBarClass: string;
  headerWashClass: string;
}

const COLUMNS: ColumnConfig[] = [
  {
    key: 'DINE_IN',
    title: 'DINE-IN',
    topBarClass: 'bg-saffron',
    headerWashClass: 'bg-amber-50/55',
  },
  {
    key: 'ONLINE',
    title: 'ONLINE',
    topBarClass: 'bg-sky-500',
    headerWashClass: 'bg-sky-50/60',
  },
  {
    key: 'PICKUP',
    title: 'PICKUP',
    topBarClass: 'bg-ember',
    headerWashClass: 'bg-orange-50/60',
  },
  {
    key: 'EXTERNAL',
    title: 'UBER EATS & DOORDASH',
    topBarClass: 'bg-gradient-to-r from-[#06C167] from-50% to-[#FF3008] to-50%',
    headerWashClass: 'bg-emerald-50/45',
  },
];

const SSE_HEARTBEAT_TIMEOUT_MS = 45_000;
const SNAPSHOT_POLL_INTERVAL_MS = 8_000;
const FAILURE_RELOAD_THRESHOLD_MS = 120_000;
const AUTO_ROTATE_INTERVAL_MS = 5_000;
const READY_CARD_HEIGHT_PX = 94;
const PREP_CARD_HEIGHT_PX = 68;
const CARD_GAP_PX = 10;
const BODY_PADDING_Y_PX = 24;

const SSE_ORDER_EVENTS = [
  'order.created',
  'order.updated',
  'order.ready',
  'order.paid',
  'order.cancelled',
  'order.fired',
] as const;

function formatClock(nowMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-AU', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone,
    })
      .format(new Date(nowMs))
      .toUpperCase();
  } catch {
    return new Date(nowMs).toLocaleTimeString('en-AU', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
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

/**
 * Sort READY orders to the top of each column (KFC QSR hierarchy),
 * preserving chronological order within READY and within PREPARING/NEW.
 */
function sortOrdersReadyFirst(orders: TvOrderDTO[]): TvOrderDTO[] {
  const ready: TvOrderDTO[] = [];
  const inProgress: TvOrderDTO[] = [];
  for (const o of orders) {
    if (o.status === 'READY') ready.push(o);
    else inProgress.push(o);
  }
  return [...ready, ...inProgress];
}

/**
 * Packs variable-height READY (94px) and PREPARING (68px) cards into pages
 * that strictly fit inside `availableHeight` with zero vertical overflow.
 */
function paginateColumnOrders(
  sortedOrders: TvOrderDTO[],
  availableHeight: number
): TvOrderDTO[][] {
  if (sortedOrders.length === 0) return [[]];
  const pages: TvOrderDTO[][] = [];
  let current: TvOrderDTO[] = [];
  let usedHeight = 0;

  for (const order of sortedOrders) {
    const cardH = order.status === 'READY' ? READY_CARD_HEIGHT_PX : PREP_CARD_HEIGHT_PX;
    const needed = current.length === 0 ? cardH : cardH + CARD_GAP_PX;

    if (current.length > 0 && usedHeight + needed > availableHeight) {
      pages.push(current);
      current = [order];
      usedHeight = cardH;
    } else {
      current.push(order);
      usedHeight += needed;
    }
  }

  if (current.length > 0) {
    pages.push(current);
  }
  return pages;
}

function getPreparingLabel(status: string): { label: string; pillClass: string } {
  switch (status) {
    case 'PLACED':
      return { label: 'NEW', pillClass: 'bg-sky-600 text-white' };
    case 'IN_KITCHEN':
      return { label: 'PREPARING', pillClass: 'bg-saffron text-char' };
    case 'PREPARING':
    default:
      return { label: 'PREPARING', pillClass: 'bg-saffron text-char' };
  }
}

function PartnerMiniBadge({ order }: { order: TvOrderDTO }) {
  const brand = getExternalPlatformBrand(order);
  if (brand === 'UBER_EATS') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#06C167] px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase">
        UBER EATS
      </span>
    );
  }
  if (brand === 'DOORDASH') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#FF3008] px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase">
        DOORDASH
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-char px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wide text-white uppercase">
      PARTNER
    </span>
  );
}

function KfcStyleOrderCard({
  order,
  columnKey,
}: {
  order: TvOrderDTO;
  columnKey: TvColumnKey;
}) {
  const isReady = order.status === 'READY';
  const orderNumberLabel =
    columnKey === 'EXTERNAL' && order.externalDisplayId
      ? order.externalDisplayId
      : order.number;
  const orderNameLabel = order.customerName?.trim() || 'Walk-in';

  if (isReady) {
    return (
      <article
        data-testid="tv-order-card"
        data-order-number={order.number}
        data-order-status={order.status}
        style={{ height: `${READY_CARD_HEIGHT_PX}px` }}
        className="flex shrink-0 flex-col justify-center overflow-hidden rounded-xl border border-border-warm border-l-[5px] border-l-herb bg-white px-4 shadow-[0_2px_10px_rgba(28,20,18,0.05)] transition-all"
      >
        {/* Badges row */}
        <div className="flex items-center gap-1.5">
          {columnKey === 'EXTERNAL' && <PartnerMiniBadge order={order} />}

          <span
            data-testid="tv-order-status-pill"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-herb px-2.5 py-0.5 font-mono text-[11px] font-extrabold tracking-wider text-white uppercase"
          >
            <Check className="h-3 w-3 stroke-[3]" />
            READY
          </span>

          {columnKey === 'DINE_IN' && order.tableNumber && (
            <span className="inline-flex shrink-0 items-center rounded-full bg-cream-deep px-2 py-0.5 font-mono text-[10px] font-extrabold text-char uppercase">
              T{order.tableNumber}
            </span>
          )}
        </div>

        {/* Giant condensed Order Number */}
        <p
          data-testid="tv-order-number"
          className="mt-1.5 truncate font-display text-[30px] leading-none font-black tracking-tight text-char tabular-nums"
        >
          {orderNumberLabel}
        </p>

        {/* Customer Name */}
        <p
          data-testid="tv-order-name"
          className="mt-1 truncate text-sm leading-none font-medium text-smoke"
        >
          {orderNameLabel}
        </p>
      </article>
    );
  }

  const prep = getPreparingLabel(order.status);

  return (
    <article
      data-testid="tv-order-card"
      data-order-number={order.number}
      data-order-status={order.status}
      style={{ height: `${PREP_CARD_HEIGHT_PX}px` }}
      className="flex shrink-0 flex-col justify-center overflow-hidden rounded-xl border border-border-warm bg-white px-3.5 shadow-[0_1px_4px_rgba(28,20,18,0.04)] transition-all"
    >
      {/* Top badge row */}
      <div className="flex items-center gap-1.5">
        {columnKey === 'EXTERNAL' && <PartnerMiniBadge order={order} />}

        <span
          data-testid="tv-order-status-pill"
          className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wider uppercase ${prep.pillClass}`}
        >
          {prep.label}
        </span>

        {columnKey === 'DINE_IN' && order.tableNumber && (
          <span className="inline-flex shrink-0 items-center rounded-full bg-cream-deep px-2 py-0.5 font-mono text-[10px] font-extrabold text-char uppercase">
            T{order.tableNumber}
          </span>
        )}
      </div>

      {/* Inline Order Number + Customer Name */}
      <div className="mt-1.5 flex items-baseline gap-2 overflow-hidden">
        <span
          data-testid="tv-order-number"
          className="shrink-0 font-display text-[22px] leading-none font-black tracking-tight text-char tabular-nums"
        >
          {orderNumberLabel}
        </span>
        <span
          data-testid="tv-order-name"
          className="truncate text-sm leading-none font-medium text-smoke"
        >
          {orderNameLabel}
        </span>
      </div>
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
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [bodyHeight, setBodyHeight] = useState<number>(760);
  const [pageIndex, setPageIndex] = useState<number>(0);

  // Measure column body height dynamically so cards never overflow the TV screen
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;

    const recalc = () => {
      const avail = Math.max(PREP_CARD_HEIGHT_PX, el.clientHeight - BODY_PADDING_Y_PX);
      setBodyHeight(avail);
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

  const sortedOrders = useMemo(() => sortOrdersReadyFirst(orders), [orders]);
  const pages = useMemo(
    () => paginateColumnOrders(sortedOrders, bodyHeight),
    [sortedOrders, bodyHeight]
  );

  const totalPages = Math.max(1, pages.length);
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

  const visibleOrders = pages[safePageIndex] ?? [];
  const firstPageCount = pages[0]?.length ?? 0;
  const overflowCount = Math.max(0, sortedOrders.length - firstPageCount);
  const hasOverflow = totalPages > 1;

  return (
    <section
      data-testid={`tv-column-${col.key}`}
      data-page-index={safePageIndex}
      data-total-pages={totalPages}
      aria-label={col.title}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border-warm bg-white shadow-[0_6px_24px_rgba(28,20,18,0.06)]"
    >
      {/* Solid Colored Top Stripe */}
      <div aria-hidden="true" className={`h-2 w-full shrink-0 ${col.topBarClass}`} />

      {/* Crisp KFC-Style Column Header */}
      <div className={`shrink-0 border-b border-border-warm/80 px-4 py-3 ${col.headerWashClass}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="truncate font-display text-xl leading-none font-black tracking-wide text-char uppercase lg:text-2xl">
            {col.title}
          </h2>
          <span className="inline-flex h-8 min-w-[2rem] shrink-0 items-center justify-center rounded-full bg-char px-2.5 font-mono text-sm font-extrabold text-white tabular-nums">
            {orders.length}
          </span>
        </div>

        {/* Overflow Auto-Rotation Notification Pill (matches mockup saffron pill) */}
        {hasOverflow && (
          <div
            data-testid={`tv-column-overflow-${col.key}`}
            className="mt-2.5 flex items-center justify-between gap-2 rounded-full bg-saffron px-3 py-1 text-char shadow-xs"
          >
            <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-extrabold uppercase">
              <BellRing className="h-3.5 w-3.5 shrink-0 animate-pulse text-char" />
              <span className="truncate">
                +{overflowCount} MORE · PAGE {safePageIndex + 1}/{totalPages} · AUTO 5s
              </span>
            </div>

            {/* Touch-friendly manual page controls */}
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label={`Previous ${col.title} page`}
                onClick={() => setPageIndex((prev) => (prev - 1 + totalPages) % totalPages)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-char/15 text-char transition hover:bg-char hover:text-cream active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Next ${col.title} page`}
                onClick={() => setPageIndex((prev) => (prev + 1) % totalPages)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-char/15 text-char transition hover:bg-char hover:text-cream active:scale-95 cursor-pointer"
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
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden bg-white px-3.5 py-3"
      >
        {visibleOrders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border-warm/80 bg-cream/40 px-4 text-center">
            <p className="font-display text-lg font-extrabold tracking-wide text-smoke/60 uppercase">
              No Active Orders
            </p>
            <p className="mt-1 font-mono text-[11px] text-smoke/55">
              Updates automatically
            </p>
          </div>
        ) : (
          visibleOrders.map((order) => (
            <KfcStyleOrderCard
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

  const isReconnecting = pollFailing || !sseConnected;

  return (
    <div
      data-testid="tv-board-root"
      className="flex h-screen w-screen flex-col overflow-hidden bg-cream text-char select-none"
    >
      {/* Iconic Bold Ember Red QSR Top Bar with Saffron Gold Bottom Stripe */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b-[5px] border-saffron bg-ember px-5 py-3 text-white shadow-md lg:px-8">
        <div className="flex items-center gap-4">
          <div className="flex items-center justify-center rounded-2xl bg-char/25 px-2.5 py-1 ring-1 ring-white/20">
            <BrandLogoAnimated
              src="/images/logo-transparent.png"
              alt={`${data.store.name} logo`}
              width={86}
              height={56}
              sizes="86px"
              priority
              imgClassName="h-11 w-auto drop-shadow"
            />
          </div>
          <div>
            <h1 className="font-display text-3xl leading-none font-black tracking-wide text-white uppercase lg:text-4xl">
              ORDER STATUS
            </h1>
            <p className="mt-1 font-mono text-[11px] font-semibold tracking-[0.14em] text-cream/90 uppercase lg:text-xs">
              FRESHLY GRILLED · PLEASE COLLECT WHEN READY
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* LIVE indicator */}
          <div className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-wider uppercase lg:text-xl">
            {!isReconnecting ? (
              <>
                <span className="h-3 w-3 animate-pulse rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E]" />
                <span className="text-white">LIVE</span>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-saffron" />
                <span className="text-saffron">SYNCING</span>
              </>
            )}
          </div>

          {/* Large Clean QSR Clock */}
          <span className="font-display text-2xl leading-none font-black tracking-wide text-white tabular-nums lg:text-3xl">
            {formatClock(nowMs, data.store.timezone)}
          </span>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex rounded-xl bg-black/20 p-2 text-white/90 transition hover:bg-black/35 hover:text-white cursor-pointer"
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
      <main className="min-h-0 flex-1 overflow-hidden p-4 lg:p-6">
        <div className="grid h-full min-h-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 lg:gap-5">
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
