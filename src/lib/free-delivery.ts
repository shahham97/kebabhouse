import { formatAUD } from './money';

export interface FreeDeliveryConfig {
  enabled: boolean;
  /** Minimum cart subtotal in integer AUD cents to unlock free delivery. */
  thresholdCents: number;
  /** Line shown while customer is below the threshold. Supports {remaining} and {threshold}. */
  bannerLine: string;
  /** Line shown once customer reaches or exceeds the threshold. */
  unlockedLine: string;
}

export interface FreeDeliveryEvaluation {
  active: boolean;
  qualified: boolean;
  thresholdCents: number;
  remainingCents: number;
  progressPct: number;
  formattedLine: string;
}

export const DEFAULT_FREE_DELIVERY_CONFIG: FreeDeliveryConfig = {
  enabled: false,
  thresholdCents: 5000,
  bannerLine: 'Add {remaining} more for FREE delivery (orders over {threshold})!',
  unlockedLine: 'You unlocked FREE delivery!',
};

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Safely parses `Store.brandingJson.freeDelivery` into a typed config with defaults.
 */
export function parseFreeDeliveryConfig(raw: unknown): FreeDeliveryConfig {
  if (!isRecord(raw)) {
    return { ...DEFAULT_FREE_DELIVERY_CONFIG };
  }

  const thresholdCents =
    typeof raw.thresholdCents === 'number' && Number.isFinite(raw.thresholdCents)
      ? Math.max(0, Math.round(raw.thresholdCents))
      : DEFAULT_FREE_DELIVERY_CONFIG.thresholdCents;

  const bannerLine =
    typeof raw.bannerLine === 'string' && raw.bannerLine.trim()
      ? raw.bannerLine.trim().slice(0, 240)
      : DEFAULT_FREE_DELIVERY_CONFIG.bannerLine;

  const unlockedLine =
    typeof raw.unlockedLine === 'string' && raw.unlockedLine.trim()
      ? raw.unlockedLine.trim().slice(0, 240)
      : DEFAULT_FREE_DELIVERY_CONFIG.unlockedLine;

  return {
    enabled: Boolean(raw.enabled),
    thresholdCents,
    bannerLine,
    unlockedLine,
  };
}

/**
 * Formats free-delivery progress copy, replacing `{remaining}` and `{threshold}` tokens
 * when present while leaving plain admin-provided text intact.
 */
function formatFreeDeliveryLine(
  template: string,
  remainingCents: number,
  thresholdCents: number
): string {
  return template
    .replaceAll('{remaining}', formatAUD(remainingCents))
    .replaceAll('{threshold}', formatAUD(thresholdCents));
}

/**
 * Evaluates free-delivery progress bar state for a given cart subtotal.
 */
export function evaluateFreeDelivery(
  config: FreeDeliveryConfig,
  subtotalCents: number
): FreeDeliveryEvaluation {
  const safeThreshold = Math.max(0, Math.round(config.thresholdCents || 0));
  const safeSubtotal = Math.max(0, Math.round(subtotalCents || 0));
  const active = Boolean(config.enabled && safeThreshold > 0);

  if (!active) {
    return {
      active: false,
      qualified: false,
      thresholdCents: safeThreshold,
      remainingCents: safeThreshold,
      progressPct: 0,
      formattedLine: '',
    };
  }

  const qualified = safeSubtotal >= safeThreshold;
  const remainingCents = qualified ? 0 : Math.max(0, safeThreshold - safeSubtotal);
  const progressPct = qualified
    ? 100
    : Math.min(100, Math.max(0, Math.round((safeSubtotal / safeThreshold) * 100)));

  const formattedLine = qualified
    ? formatFreeDeliveryLine(config.unlockedLine, 0, safeThreshold)
    : formatFreeDeliveryLine(config.bannerLine, remainingCents, safeThreshold);

  return {
    active: true,
    qualified,
    thresholdCents: safeThreshold,
    remainingCents,
    progressPct,
    formattedLine,
  };
}

/**
 * Returns `0` when free delivery is enabled and subtotal meets or exceeds the threshold.
 */
export function resolveEffectiveDeliveryFeeCents(
  baseFeeCents: number,
  subtotalCents: number,
  config?: FreeDeliveryConfig | null
): number {
  const safeBase = Math.max(0, Math.round(baseFeeCents || 0));
  if (!config || !config.enabled || config.thresholdCents <= 0) {
    return safeBase;
  }
  return subtotalCents >= config.thresholdCents ? 0 : safeBase;
}
