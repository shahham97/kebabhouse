export type PromotionRuntimeStatus = 'DISABLED' | 'COMING_SOON' | 'LIVE' | 'EXPIRED';

export interface HomepagePromotionItem {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  variantId: string;
  /** Revised promotional price in integer AUD cents. */
  promoPriceCents: number;
  quantity: number;
  /** Optional ISO-8601 UTC start timestamp. When in the future, displays "Coming Soon". */
  startsAt: string | null;
  /** Optional ISO-8601 UTC end timestamp. After this time, promotion hides automatically. */
  endsAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function normalizeIsoTimestamp(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function normalizeText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

/**
 * Safely parses `Store.brandingJson.homepagePromotions` into a typed array.
 */
export function parseHomepagePromotions(raw: unknown): HomepagePromotionItem[] {
  if (!Array.isArray(raw)) return [];

  const out: HomepagePromotionItem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!isRecord(entry)) continue;

    const id = normalizeText(entry.id, 80);
    const variantId = normalizeText(entry.variantId, 80);
    if (!id || !variantId || seenIds.has(id)) continue;
    seenIds.add(id);

    const promoPriceCents =
      typeof entry.promoPriceCents === 'number' && Number.isFinite(entry.promoPriceCents)
        ? Math.max(0, Math.round(entry.promoPriceCents))
        : 0;

    const quantity =
      typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)
        ? Math.min(20, Math.max(1, Math.round(entry.quantity)))
        : 1;

    const sortOrder =
      typeof entry.sortOrder === 'number' && Number.isFinite(entry.sortOrder)
        ? Math.round(entry.sortOrder)
        : i;

    const nowIso = new Date().toISOString();
    out.push({
      id,
      enabled: Boolean(entry.enabled),
      title: normalizeText(entry.title, 140, 'Limited-Time Promotion'),
      subtitle: normalizeText(entry.subtitle, 320, ''),
      badgeText: normalizeText(entry.badgeText, 40, 'FLASH PROMO'),
      imageUrl: normalizeText(entry.imageUrl, 500, ''),
      variantId,
      promoPriceCents,
      quantity,
      startsAt: normalizeIsoTimestamp(entry.startsAt),
      endsAt: normalizeIsoTimestamp(entry.endsAt),
      sortOrder,
      createdAt: normalizeIsoTimestamp(entry.createdAt) ?? nowIso,
      updatedAt: normalizeIsoTimestamp(entry.updatedAt) ?? nowIso,
    });
  }

  return out.sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Evaluates live promotion status at `now`.
 * - DISABLED when `enabled === false`
 * - EXPIRED when `endsAt` is reached (`now >= endsAt`)
 * - COMING_SOON when `startsAt` is in the future (`now < startsAt`)
 * - LIVE otherwise
 */
export function resolvePromotionStatus(
  promo: Pick<HomepagePromotionItem, 'enabled' | 'startsAt' | 'endsAt'>,
  now: Date = new Date()
): PromotionRuntimeStatus {
  if (!promo.enabled) return 'DISABLED';

  const nowMs = now.getTime();
  if (promo.endsAt) {
    const endMs = new Date(promo.endsAt).getTime();
    if (!Number.isNaN(endMs) && nowMs >= endMs) return 'EXPIRED';
  }

  if (promo.startsAt) {
    const startMs = new Date(promo.startsAt).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return 'COMING_SOON';
  }

  return 'LIVE';
}

export function isPromotionVisibleOnHomepage(
  promo: Pick<HomepagePromotionItem, 'enabled' | 'startsAt' | 'endsAt'>,
  now: Date = new Date()
): boolean {
  const status = resolvePromotionStatus(promo, now);
  return status === 'COMING_SOON' || status === 'LIVE';
}

/**
 * Formats remaining milliseconds into a concise live countdown string.
 */
export function formatCountdownDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  if (hours > 0) {
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  if (minutes > 0) {
    return `${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(seconds)}s`;
}

/**
 * Server-side price override resolver: returns the lowest active promotional price
 * for `variantId` ONLY when a promotion targeting it is currently LIVE.
 */
export function resolveLivePromoPriceCents(
  promotions: HomepagePromotionItem[],
  variantId: string,
  now: Date = new Date()
): number | null {
  let best: number | null = null;
  for (const promo of promotions) {
    if (promo.variantId !== variantId) continue;
    if (resolvePromotionStatus(promo, now) !== 'LIVE') continue;
    if (best === null || promo.promoPriceCents < best) {
      best = promo.promoPriceCents;
    }
  }
  return best;
}
