import { DEFAULT_TZ, formatDateTimeLocalInTz, formatStoreDateTime } from './time';

export const DELIVERY_WINDOW_START_HOUR = 17; // 5:00 PM
export const DELIVERY_WINDOW_END_HOUR = 21; // 9:00 PM
export const DELIVERY_HOURS_LABEL = '5:00 PM – 9:00 PM';
export const DELIVERY_HOURS_MESSAGE =
  'Delivery is available from 5:00 PM – 9:00 PM only. Pickup is available during all opening hours.';

/**
 * Returns true when `date` falls within the daily delivery window
 * (5:00 PM – 9:00 PM in the store timezone).
 */
export function isWithinDeliveryWindow(date: Date = new Date(), tz: string = DEFAULT_TZ): boolean {
  const local = formatDateTimeLocalInTz(date, tz); // "YYYY-MM-DDTHH:mm"
  const match = /T(\d{2}):(\d{2})$/.exec(local);
  if (!match) return false;
  const hour = Number(match[1]);
  if (!Number.isFinite(hour)) return false;
  return hour >= DELIVERY_WINDOW_START_HOUR && hour < DELIVERY_WINDOW_END_HOUR;
}

export interface OrderingToggleRule {
  disabled: boolean;
  /** Canonical ISO-8601 UTC timestamp when this rule automatically re-enables, or null for manual only. */
  resumeAt: string | null;
  message: string;
}

export interface PreOrderLowerLimitConfig {
  enabled: boolean;
  /** Earliest allowed pre-order date & time (ISO-8601 UTC). */
  minDateTime: string | null;
  /** Optional ISO-8601 UTC timestamp when this lower limit automatically lifts itself. */
  autoDisableAt: string | null;
  message: string;
}

export interface OnlineOrderingControlConfig {
  allOnline: OrderingToggleRule;
  delivery: OrderingToggleRule;
  pickup: OrderingToggleRule;
  asap: OrderingToggleRule;
  preOrder: OrderingToggleRule;
  preOrderMinLimit: PreOrderLowerLimitConfig;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface LegacyOnlinePauseInput {
  onlinePaused: boolean;
  pauseMessage?: string | null;
  pauseResumeAt?: Date | string | null;
}

export interface ResolvedRuleStatus {
  /** Effective disabled state right now (false if auto-resumed). */
  disabled: boolean;
  /** Stored flag in configuration before evaluating resumeAt. */
  configuredDisabled: boolean;
  /** True when configuredDisabled was true, resumeAt was reached, and rule auto-resumed. */
  autoResumed: boolean;
  /** Effective scheduled resume time ISO string when disabled (null when auto-resumed). */
  resumeAt: string | null;
  /** Notice message while actively disabled (empty when auto-resumed/enabled). */
  message: string;
}

export interface ResolvedPreOrderMinLimit {
  /** True only when lower limit is enabled, not auto-lifted, and minDateTime is still in the future. */
  active: boolean;
  configuredEnabled: boolean;
  autoLifted: boolean;
  expired: boolean;
  minDateTime: string | null;
  autoDisableAt: string | null;
  message: string;
}

export interface ResolvedOnlineOrderingState {
  rules: {
    allOnline: ResolvedRuleStatus;
    delivery: ResolvedRuleStatus;
    pickup: ResolvedRuleStatus;
    asap: ResolvedRuleStatus;
    preOrder: ResolvedRuleStatus;
  };
  legacyTillAsapPaused: boolean;
  legacyTillPauseMessage: string | null;
  legacyTillPauseResumeAt: string | null;
  masterDisabled: boolean;
  deliveryDisabled: boolean;
  pickupDisabled: boolean;
  asapDisabled: boolean;
  preOrderDisabled: boolean;
  /** True when no online order can currently be placed at all. */
  allOnlineDisabled: boolean;
  preOrderMinLimit: ResolvedPreOrderMinLimit;
  overallBannerMessage: string;
  overallResumeAt: string | null;
  /** Earliest future ISO timestamp when any active rule or lower limit will automatically transition. */
  nextTransitionAt: string | null;
}

export type OrderingValidationErrorCode =
  | 'ALL_DISABLED'
  | 'DELIVERY_DISABLED'
  | 'PICKUP_DISABLED'
  | 'ASAP_DISABLED'
  | 'PREORDER_DISABLED'
  | 'PREORDER_BEFORE_MIN';

export type OrderingValidationResult =
  | { ok: true }
  | { ok: false; code: OrderingValidationErrorCode; message: string };

export const DEFAULT_ORDERING_TOGGLE_RULE: OrderingToggleRule = {
  disabled: false,
  resumeAt: null,
  message: '',
};

export const DEFAULT_ONLINE_ORDERING_CONTROL: OnlineOrderingControlConfig = {
  allOnline: { ...DEFAULT_ORDERING_TOGGLE_RULE },
  delivery: { ...DEFAULT_ORDERING_TOGGLE_RULE },
  pickup: { ...DEFAULT_ORDERING_TOGGLE_RULE },
  asap: { ...DEFAULT_ORDERING_TOGGLE_RULE },
  preOrder: { ...DEFAULT_ORDERING_TOGGLE_RULE },
  preOrderMinLimit: {
    enabled: false,
    minDateTime: null,
    autoDisableAt: null,
    message: '',
  },
  updatedAt: null,
  updatedBy: null,
};

export const DEFAULT_ALL_DISABLED_MESSAGE =
  'Online ordering is temporarily paused. Please check back shortly or visit us in-store.';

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

function normalizeMessage(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, 500);
}

function parseToggleRule(raw: unknown): OrderingToggleRule {
  if (!isRecord(raw)) {
    return { ...DEFAULT_ORDERING_TOGGLE_RULE };
  }
  const disabled = Boolean(raw.disabled);
  return {
    disabled,
    resumeAt: disabled ? normalizeIsoTimestamp(raw.resumeAt) : null,
    message: normalizeMessage(raw.message),
  };
}

/**
 * Defensively parses `Store.brandingJson.onlineOrderingControl` with safe defaults.
 */
export function parseOnlineOrderingControl(raw: unknown): OnlineOrderingControlConfig {
  if (!isRecord(raw)) {
    return {
      allOnline: { ...DEFAULT_ORDERING_TOGGLE_RULE },
      delivery: { ...DEFAULT_ORDERING_TOGGLE_RULE },
      pickup: { ...DEFAULT_ORDERING_TOGGLE_RULE },
      asap: { ...DEFAULT_ORDERING_TOGGLE_RULE },
      preOrder: { ...DEFAULT_ORDERING_TOGGLE_RULE },
      preOrderMinLimit: { ...DEFAULT_ONLINE_ORDERING_CONTROL.preOrderMinLimit },
      updatedAt: null,
      updatedBy: null,
    };
  }

  const rawMin = isRecord(raw.preOrderMinLimit) ? raw.preOrderMinLimit : {};
  const enabled = Boolean(rawMin.enabled);
  const minDateTime = normalizeIsoTimestamp(rawMin.minDateTime);

  return {
    allOnline: parseToggleRule(raw.allOnline),
    delivery: parseToggleRule(raw.delivery),
    pickup: parseToggleRule(raw.pickup),
    asap: parseToggleRule(raw.asap),
    preOrder: parseToggleRule(raw.preOrder),
    preOrderMinLimit: {
      enabled: enabled && Boolean(minDateTime),
      minDateTime: enabled ? minDateTime : minDateTime,
      autoDisableAt: enabled ? normalizeIsoTimestamp(rawMin.autoDisableAt) : null,
      message: normalizeMessage(rawMin.message),
    },
    updatedAt: normalizeIsoTimestamp(raw.updatedAt),
    updatedBy:
      typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
        ? raw.updatedBy.trim().slice(0, 120)
        : null,
  };
}

function resolveRule(rule: OrderingToggleRule, nowMs: number): ResolvedRuleStatus {
  const resumeIso = normalizeIsoTimestamp(rule.resumeAt);
  const resumeMs = resumeIso ? new Date(resumeIso).getTime() : null;

  if (rule.disabled && resumeMs !== null && nowMs >= resumeMs) {
    return {
      disabled: false,
      configuredDisabled: true,
      autoResumed: true,
      resumeAt: null,
      message: '',
    };
  }

  return {
    disabled: rule.disabled,
    configuredDisabled: rule.disabled,
    autoResumed: false,
    resumeAt: rule.disabled ? resumeIso : null,
    message: rule.disabled ? rule.message : '',
  };
}

/**
 * Returns true if a rule still has an active flag, scheduled resume timestamp,
 * or saved closure message attached to it.
 */
export function ruleHasStoredData(rule: OrderingToggleRule): boolean {
  return Boolean(rule.disabled || rule.resumeAt || rule.message.trim());
}

/**
 * Clears expired auto-resumed disable periods and expired/auto-lifted pre-order
 * lower limits so stale dates and notice messages are permanently removed from storage.
 */
export function pruneExpiredOnlineOrderingControl(
  config: OnlineOrderingControlConfig,
  now: Date = new Date()
): { control: OnlineOrderingControlConfig; changed: boolean } {
  const nowMs = now.getTime();
  let changed = false;

  const pruneRule = (rule: OrderingToggleRule): OrderingToggleRule => {
    const resumeIso = normalizeIsoTimestamp(rule.resumeAt);
    const resumeMs = resumeIso ? new Date(resumeIso).getTime() : null;
    const isExpired = rule.disabled && resumeMs !== null && nowMs >= resumeMs;
    const hasOrphanData = !rule.disabled && (Boolean(rule.resumeAt) || Boolean(rule.message.trim()));
    if (isExpired || hasOrphanData) {
      changed = true;
      return { ...DEFAULT_ORDERING_TOGGLE_RULE };
    }
    return rule;
  };

  const allOnline = pruneRule(config.allOnline);
  const delivery = pruneRule(config.delivery);
  const pickup = pruneRule(config.pickup);
  const asap = pruneRule(config.asap);
  const preOrder = pruneRule(config.preOrder);

  let preOrderMinLimit = config.preOrderMinLimit;
  const minIso = normalizeIsoTimestamp(preOrderMinLimit.minDateTime);
  const autoLiftIso = normalizeIsoTimestamp(preOrderMinLimit.autoDisableAt);
  const minMs = minIso ? new Date(minIso).getTime() : null;
  const autoLiftMs = autoLiftIso ? new Date(autoLiftIso).getTime() : null;
  const limitAutoLifted =
    preOrderMinLimit.enabled && autoLiftMs !== null && nowMs >= autoLiftMs;
  const limitExpired =
    preOrderMinLimit.enabled && !limitAutoLifted && minMs !== null && nowMs >= minMs;
  const limitHasOrphanData =
    !preOrderMinLimit.enabled &&
    (Boolean(preOrderMinLimit.minDateTime) ||
      Boolean(preOrderMinLimit.autoDisableAt) ||
      Boolean(preOrderMinLimit.message.trim()));

  if (limitAutoLifted || limitExpired || limitHasOrphanData) {
    changed = true;
    preOrderMinLimit = {
      enabled: false,
      minDateTime: null,
      autoDisableAt: null,
      message: '',
    };
  }

  if (!changed) {
    return { control: config, changed: false };
  }

  return {
    changed: true,
    control: {
      allOnline,
      delivery,
      pickup,
      asap,
      preOrder,
      preOrderMinLimit,
      updatedAt: now.toISOString(),
      updatedBy: 'Auto-Resume',
    },
  };
}

function pickEarliestIso(isos: Array<string | null | undefined>, nowMs: number): string | null {
  let earliestMs: number | null = null;
  let earliestIso: string | null = null;
  for (const iso of isos) {
    if (!iso) continue;
    const ms = new Date(iso).getTime();
    if (Number.isNaN(ms) || ms <= nowMs) continue;
    if (earliestMs === null || ms < earliestMs) {
      earliestMs = ms;
      earliestIso = new Date(ms).toISOString();
    }
  }
  return earliestIso;
}

function earliestResumeForPair(
  aDisabled: boolean,
  aResumeAt: string | null,
  bDisabled: boolean,
  bResumeAt: string | null,
  nowMs: number
): string | null {
  if (aDisabled && bDisabled) {
    return pickEarliestIso([aResumeAt, bResumeAt], nowMs);
  }
  if (aDisabled) return pickEarliestIso([aResumeAt], nowMs);
  if (bDisabled) return pickEarliestIso([bResumeAt], nowMs);
  return null;
}

/**
 * Evaluates the live effective online ordering state at `now`, respecting scheduled
 * auto-resume timestamps, pre-order lower limit auto-lift, and legacy Till pause.
 */
export function resolveOnlineOrderingState(
  config: OnlineOrderingControlConfig,
  legacy?: LegacyOnlinePauseInput | null,
  now: Date = new Date()
): ResolvedOnlineOrderingState {
  const nowMs = now.getTime();

  const rules = {
    allOnline: resolveRule(config.allOnline, nowMs),
    delivery: resolveRule(config.delivery, nowMs),
    pickup: resolveRule(config.pickup, nowMs),
    asap: resolveRule(config.asap, nowMs),
    preOrder: resolveRule(config.preOrder, nowMs),
  };

  // Respect legacy Store.onlinePaused (used by Till quick-pause & Settings)
  let legacyTillAsapPaused = false;
  let legacyTillPauseResumeAt: string | null = null;
  const legacyTillPauseMessage = legacy?.pauseMessage?.trim() || null;

  if (legacy?.onlinePaused) {
    const rawResume =
      legacy.pauseResumeAt instanceof Date
        ? legacy.pauseResumeAt.toISOString()
        : typeof legacy.pauseResumeAt === 'string'
          ? normalizeIsoTimestamp(legacy.pauseResumeAt)
          : null;
    const resumeMs = rawResume ? new Date(rawResume).getTime() : null;
    if (resumeMs !== null && nowMs >= resumeMs) {
      legacyTillAsapPaused = false;
      legacyTillPauseResumeAt = null;
    } else {
      legacyTillAsapPaused = true;
      legacyTillPauseResumeAt = rawResume;
    }
  }

  const masterDisabled = rules.allOnline.disabled;
  const deliveryDisabled = masterDisabled || rules.delivery.disabled;
  const pickupDisabled = masterDisabled || rules.pickup.disabled;
  const asapDisabled = masterDisabled || rules.asap.disabled || legacyTillAsapPaused;
  const preOrderDisabled = masterDisabled || rules.preOrder.disabled;

  const allOnlineDisabled =
    masterDisabled || (deliveryDisabled && pickupDisabled) || (asapDisabled && preOrderDisabled);

  // Resolve pre-order lower limit
  const minIso = normalizeIsoTimestamp(config.preOrderMinLimit.minDateTime);
  const autoLiftIso = normalizeIsoTimestamp(config.preOrderMinLimit.autoDisableAt);
  const minMs = minIso ? new Date(minIso).getTime() : null;
  const autoLiftMs = autoLiftIso ? new Date(autoLiftIso).getTime() : null;

  const configuredEnabled = Boolean(config.preOrderMinLimit.enabled && minIso);
  const autoLifted = configuredEnabled && autoLiftMs !== null && nowMs >= autoLiftMs;
  const expired = configuredEnabled && !autoLifted && minMs !== null && nowMs >= minMs;
  const preOrderLimitActive =
    !preOrderDisabled && configuredEnabled && !autoLifted && !expired && minMs !== null;

  const preOrderMinLimit: ResolvedPreOrderMinLimit = {
    active: preOrderLimitActive,
    configuredEnabled,
    autoLifted,
    expired,
    minDateTime: minIso,
    autoDisableAt: autoLiftIso,
    message: config.preOrderMinLimit.message,
  };

  // Overall banner message & resume timestamp when all online ordering is unavailable
  let overallBannerMessage = '';
  let overallResumeAt: string | null = null;

  if (allOnlineDisabled) {
    if (masterDisabled) {
      overallBannerMessage = rules.allOnline.message || DEFAULT_ALL_DISABLED_MESSAGE;
      overallResumeAt = pickEarliestIso([rules.allOnline.resumeAt], nowMs);
    } else if (deliveryDisabled && pickupDisabled) {
      const parts = [rules.delivery.message, rules.pickup.message].filter(Boolean);
      const uniqueParts = [...new Set(parts)];
      overallBannerMessage =
        uniqueParts.length > 0
          ? uniqueParts.join(' · ')
          : 'Both delivery and pickup online ordering are temporarily paused.';
      overallResumeAt = earliestResumeForPair(
        rules.delivery.disabled,
        rules.delivery.resumeAt,
        rules.pickup.disabled,
        rules.pickup.resumeAt,
        nowMs
      );
    } else if (asapDisabled && preOrderDisabled) {
      const asapMsg =
        rules.asap.message || (legacyTillAsapPaused ? legacyTillPauseMessage || '' : '');
      const parts = [asapMsg, rules.preOrder.message].filter(Boolean);
      const uniqueParts = [...new Set(parts)];
      overallBannerMessage =
        uniqueParts.length > 0
          ? uniqueParts.join(' · ')
          : 'Both ASAP and scheduled pre-orders are temporarily paused.';
      const effectiveAsapResume = pickEarliestIso(
        [
          rules.asap.disabled ? rules.asap.resumeAt : null,
          legacyTillAsapPaused ? legacyTillPauseResumeAt : null,
        ],
        nowMs
      );
      overallResumeAt = earliestResumeForPair(
        asapDisabled,
        effectiveAsapResume,
        rules.preOrder.disabled,
        rules.preOrder.resumeAt,
        nowMs
      );
    }
  }

  const nextTransitionAt = pickEarliestIso(
    [
      rules.allOnline.disabled ? rules.allOnline.resumeAt : null,
      rules.delivery.disabled ? rules.delivery.resumeAt : null,
      rules.pickup.disabled ? rules.pickup.resumeAt : null,
      rules.asap.disabled ? rules.asap.resumeAt : null,
      rules.preOrder.disabled ? rules.preOrder.resumeAt : null,
      legacyTillAsapPaused ? legacyTillPauseResumeAt : null,
      preOrderMinLimit.active ? preOrderMinLimit.autoDisableAt : null,
      preOrderMinLimit.active ? preOrderMinLimit.minDateTime : null,
    ],
    nowMs
  );

  return {
    rules,
    legacyTillAsapPaused,
    legacyTillPauseMessage,
    legacyTillPauseResumeAt,
    masterDisabled,
    deliveryDisabled,
    pickupDisabled,
    asapDisabled,
    preOrderDisabled,
    allOnlineDisabled,
    preOrderMinLimit,
    overallBannerMessage,
    overallResumeAt,
    nextTransitionAt,
  };
}

function withResumeHint(baseMessage: string, resumeAt: string | null, tz: string): string {
  if (!resumeAt) return baseMessage;
  return `${baseMessage} Expected back: ${formatStoreDateTime(resumeAt, tz)}.`;
}

/**
 * Validates a customer web order attempt against the live resolved ordering state.
 */
export function validateWebOrderAgainstOrderingState(
  state: ResolvedOnlineOrderingState,
  input: {
    fulfilment: string;
    timing: 'ASAP' | 'SCHEDULED';
    scheduledFor?: Date | null;
  },
  tz = DEFAULT_TZ
): OrderingValidationResult {
  if (state.allOnlineDisabled) {
    return {
      ok: false,
      code: 'ALL_DISABLED',
      message: withResumeHint(
        state.overallBannerMessage || DEFAULT_ALL_DISABLED_MESSAGE,
        state.overallResumeAt,
        tz
      ),
    };
  }

  if (input.fulfilment === 'DELIVERY' && state.deliveryDisabled) {
    const base =
      state.rules.delivery.message ||
      'Online delivery orders are temporarily unavailable. Please choose Pickup instead.';
    return {
      ok: false,
      code: 'DELIVERY_DISABLED',
      message: withResumeHint(base, state.rules.delivery.resumeAt, tz),
    };
  }

  if (input.fulfilment === 'PICKUP' && state.pickupDisabled) {
    const base =
      state.rules.pickup.message ||
      'Online pickup orders are temporarily unavailable. Please choose Delivery instead.';
    return {
      ok: false,
      code: 'PICKUP_DISABLED',
      message: withResumeHint(base, state.rules.pickup.resumeAt, tz),
    };
  }

  if (input.timing === 'ASAP' && state.asapDisabled) {
    const base =
      state.rules.asap.message ||
      state.legacyTillPauseMessage ||
      'ASAP online ordering is temporarily paused. Please schedule a pre-order.';
    const resumeAt = state.rules.asap.disabled
      ? state.rules.asap.resumeAt
      : state.legacyTillPauseResumeAt;
    return {
      ok: false,
      code: 'ASAP_DISABLED',
      message: withResumeHint(base, resumeAt, tz),
    };
  }

  if (input.timing === 'SCHEDULED' && state.preOrderDisabled) {
    const base =
      state.rules.preOrder.message ||
      'Scheduled pre-orders are temporarily unavailable. Please choose ASAP instead.';
    return {
      ok: false,
      code: 'PREORDER_DISABLED',
      message: withResumeHint(base, state.rules.preOrder.resumeAt, tz),
    };
  }

  if (
    input.timing === 'SCHEDULED' &&
    state.preOrderMinLimit.active &&
    state.preOrderMinLimit.minDateTime &&
    input.scheduledFor instanceof Date &&
    !Number.isNaN(input.scheduledFor.getTime())
  ) {
    const minDate = new Date(state.preOrderMinLimit.minDateTime);
    if (input.scheduledFor.getTime() < minDate.getTime()) {
      const formattedMin = formatStoreDateTime(minDate, tz);
      const custom = state.preOrderMinLimit.message;
      const message = custom
        ? `${custom} (Earliest allowed: ${formattedMin}.)`
        : `Pre-orders are currently available from ${formattedMin} onwards.`;
      return {
        ok: false,
        code: 'PREORDER_BEFORE_MIN',
        message,
      };
    }
  }

  return { ok: true };
}
