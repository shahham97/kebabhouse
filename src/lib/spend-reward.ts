export type SpendRewardClaimMode = 'PROMPT' | 'AUTO_ADD';
export type SpendRewardRuntimeStatus = 'DISABLED' | 'COMING_SOON' | 'LIVE' | 'EXPIRED';

export interface SpendRewardConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  /** Minimum qualifying cart subtotal in integer AUD cents. */
  minSpendCents: number;
  /** Variant ID of the free reward item. */
  rewardVariantId: string;
  claimMode: SpendRewardClaimMode;
  /** Optional ISO-8601 UTC start timestamp. */
  startsAt: string | null;
  /** Optional ISO-8601 UTC end timestamp. */
  endsAt: string | null;
}

export interface SpendRewardProgress {
  active: boolean;
  qualified: boolean;
  thresholdCents: number;
  remainingCents: number;
  progressPct: number;
}

export const DEFAULT_SPEND_REWARD_CONFIG: SpendRewardConfig = {
  enabled: false,
  badgeText: 'SPECIAL OFFER',
  title: 'Spend $50 & Get a FREE Cheese Garlic Bread!',
  subtitle:
    'Spend $50 or more today and enjoy a freshly baked Cheese Garlic Bread for FREE — no promo code needed.',
  minSpendCents: 5000,
  rewardVariantId: '',
  claimMode: 'PROMPT',
  startsAt: null,
  endsAt: null,
};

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

function normalizeText(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

/**
 * Safely parses `Store.brandingJson.spendReward` into a typed config with safe defaults.
 */
export function parseSpendRewardConfig(raw: unknown): SpendRewardConfig {
  if (!isRecord(raw)) {
    return { ...DEFAULT_SPEND_REWARD_CONFIG };
  }

  const minSpendCents =
    typeof raw.minSpendCents === 'number' && Number.isFinite(raw.minSpendCents)
      ? Math.max(0, Math.round(raw.minSpendCents))
      : DEFAULT_SPEND_REWARD_CONFIG.minSpendCents;

  const claimMode: SpendRewardClaimMode =
    raw.claimMode === 'AUTO_ADD' ? 'AUTO_ADD' : 'PROMPT';

  return {
    enabled: Boolean(raw.enabled),
    badgeText: normalizeText(raw.badgeText, 40, DEFAULT_SPEND_REWARD_CONFIG.badgeText),
    title: normalizeText(raw.title, 160, DEFAULT_SPEND_REWARD_CONFIG.title),
    subtitle: normalizeText(raw.subtitle, 320, DEFAULT_SPEND_REWARD_CONFIG.subtitle),
    minSpendCents,
    rewardVariantId:
      typeof raw.rewardVariantId === 'string' ? raw.rewardVariantId.trim().slice(0, 80) : '',
    claimMode,
    startsAt: normalizeIsoTimestamp(raw.startsAt),
    endsAt: normalizeIsoTimestamp(raw.endsAt),
  };
}

/**
 * Evaluates live runtime status of the spend-threshold free item offer.
 */
export function resolveSpendRewardStatus(
  config: Pick<SpendRewardConfig, 'enabled' | 'rewardVariantId' | 'minSpendCents' | 'startsAt' | 'endsAt'>,
  now: Date = new Date()
): SpendRewardRuntimeStatus {
  if (!config.enabled || !config.rewardVariantId || config.minSpendCents <= 0) {
    return 'DISABLED';
  }

  const nowMs = now.getTime();
  if (config.endsAt) {
    const endMs = new Date(config.endsAt).getTime();
    if (!Number.isNaN(endMs) && nowMs >= endMs) return 'EXPIRED';
  }

  if (config.startsAt) {
    const startMs = new Date(config.startsAt).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return 'COMING_SOON';
  }

  return 'LIVE';
}

/**
 * Evaluates progress toward unlocking the free reward item for a given qualifying subtotal.
 */
export function evaluateSpendRewardProgress(
  config: Pick<SpendRewardConfig, 'enabled' | 'rewardVariantId' | 'minSpendCents' | 'startsAt' | 'endsAt'>,
  qualifyingSubtotalCents: number,
  now: Date = new Date()
): SpendRewardProgress {
  const safeThreshold = Math.max(0, Math.round(config.minSpendCents || 0));
  const safeSubtotal = Math.max(0, Math.round(qualifyingSubtotalCents || 0));
  const status = resolveSpendRewardStatus(config, now);

  if (status !== 'LIVE' || safeThreshold <= 0) {
    return {
      active: false,
      qualified: false,
      thresholdCents: safeThreshold,
      remainingCents: safeThreshold,
      progressPct: 0,
    };
  }

  const qualified = safeSubtotal >= safeThreshold;
  const remainingCents = qualified ? 0 : Math.max(0, safeThreshold - safeSubtotal);
  const progressPct = qualified
    ? 100
    : Math.min(100, Math.max(0, Math.round((safeSubtotal / safeThreshold) * 100)));

  return {
    active: true,
    qualified,
    thresholdCents: safeThreshold,
    remainingCents,
    progressPct,
  };
}
