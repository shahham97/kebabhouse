'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  PlayCircle,
  Power,
  Save,
  ShieldAlert,
  Store,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  pruneExpiredOnlineOrderingControl,
  resolveOnlineOrderingState,
  ruleHasStoredData,
  type OnlineOrderingControlConfig,
  type OrderingToggleRule,
} from '@/lib/online-ordering';
import {
  formatDateTimeLocalInTz,
  formatStoreDateTime,
  parseDateTimeLocalInTz,
} from '@/lib/time';
import { updateOnlineOrderingControlAction } from '@/modules/admin/actions';
import { cn } from '@/lib/utils';

type IndividualKey = 'delivery' | 'pickup' | 'asap' | 'preOrder';

interface RuleDraft {
  disabled: boolean;
  resumeLocal: string;
  message: string;
}

interface LimitDraft {
  enabled: boolean;
  minLocal: string;
  autoDisableLocal: string;
  message: string;
}

export interface OnlineOrderingControlData {
  store: {
    id: string;
    name: string;
    timezone: string;
    onlinePaused: boolean;
    pauseMessage: string | null;
    pauseResumeAt: string | null;
  };
  control: OnlineOrderingControlConfig;
  serverNowIso: string;
}

const CHANNEL_META: Array<{
  key: IndividualKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultMsgPlaceholder: string;
}> = [
  {
    key: 'delivery',
    label: 'Delivery',
    description: 'Disable online delivery checkout while keeping pickup available.',
    icon: Truck,
    defaultMsgPlaceholder: 'e.g. Delivery drivers unavailable — Pickup is still open.',
  },
  {
    key: 'pickup',
    label: 'Pickup',
    description: 'Disable online pickup checkout while keeping delivery available.',
    icon: Store,
    defaultMsgPlaceholder: 'e.g. Counter pickup temporarily unavailable — try Delivery.',
  },
  {
    key: 'asap',
    label: 'ASAP Orders',
    description: 'Pause immediate ASAP orders while still accepting scheduled pre-orders.',
    icon: Clock,
    defaultMsgPlaceholder: 'e.g. Kitchen slammed — please schedule a pre-order for later.',
  },
  {
    key: 'preOrder',
    label: 'Pre-Orders',
    description: 'Disable future scheduled pre-orders while keeping ASAP orders active.',
    icon: CalendarClock,
    defaultMsgPlaceholder: 'e.g. Pre-orders temporarily paused — ASAP ordering is open.',
  },
];

function ruleToDraft(rule: OrderingToggleRule, tz: string): RuleDraft {
  if (!rule.disabled) {
    return {
      disabled: false,
      resumeLocal: '',
      message: '',
    };
  }
  return {
    disabled: true,
    resumeLocal: rule.resumeAt ? formatDateTimeLocalInTz(rule.resumeAt, tz) : '',
    message: rule.message,
  };
}

function controlToLimitDraft(control: OnlineOrderingControlConfig, tz: string): LimitDraft {
  return {
    enabled: control.preOrderMinLimit.enabled,
    minLocal: control.preOrderMinLimit.minDateTime
      ? formatDateTimeLocalInTz(control.preOrderMinLimit.minDateTime, tz)
      : '',
    autoDisableLocal: control.preOrderMinLimit.autoDisableAt
      ? formatDateTimeLocalInTz(control.preOrderMinLimit.autoDisableAt, tz)
      : '',
    message: control.preOrderMinLimit.message,
  };
}

function computePresetLocal(minutesFromNow: number, tz: string): string {
  return formatDateTimeLocalInTz(new Date(Date.now() + minutesFromNow * 60_000), tz);
}

function computeTomorrow11amLocal(tz: string): string {
  const nowStr = formatDateTimeLocalInTz(new Date(), tz);
  const datePart = nowStr.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return computePresetLocal(24 * 60, tz);
  const nextUtc = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  const nextDateStr = formatDateTimeLocalInTz(nextUtc, tz).slice(0, 10);
  return `${nextDateStr}T11:00`;
}

function parseOptionalLocal(localStr: string, tz: string): { ok: true; iso: string | null } | { ok: false } {
  const trimmed = localStr.trim();
  if (!trimmed) return { ok: true, iso: null };
  const parsed = parseDateTimeLocalInTz(trimmed, tz);
  if (!parsed) return { ok: false };
  return { ok: true, iso: parsed.toISOString() };
}

export function OnlineOrderingControlPanel({ data }: { data: OnlineOrderingControlData }) {
  const router = useRouter();
  const tz = data.store.timezone || 'Australia/Canberra';

  const [isPending, startTransition] = useTransition();
  const [savedControl, setSavedControl] = useState<OnlineOrderingControlConfig>(data.control);
  const [legacyPaused, setLegacyPaused] = useState(data.store.onlinePaused);
  const [legacyMessage, setLegacyMessage] = useState(data.store.pauseMessage);
  const [legacyResumeAt, setLegacyResumeAt] = useState(data.store.pauseResumeAt);

  const [allDraft, setAllDraft] = useState<RuleDraft>(() =>
    ruleToDraft(data.control.allOnline, tz)
  );
  const [channelDrafts, setChannelDrafts] = useState<Record<IndividualKey, RuleDraft>>(() => ({
    delivery: ruleToDraft(data.control.delivery, tz),
    pickup: ruleToDraft(data.control.pickup, tz),
    asap: ruleToDraft(data.control.asap, tz),
    preOrder: ruleToDraft(data.control.preOrder, tz),
  }));
  const [limitDraft, setLimitDraft] = useState<LimitDraft>(() =>
    controlToLimitDraft(data.control, tz)
  );

  const [clockTickMs, setClockTickMs] = useState(() => new Date(data.serverNowIso).getTime());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const resolved = useMemo(
    () =>
      resolveOnlineOrderingState(
        savedControl,
        {
          onlinePaused: legacyPaused,
          pauseMessage: legacyMessage,
          pauseResumeAt: legacyResumeAt,
        },
        new Date(clockTickMs)
      ),
    [savedControl, legacyPaused, legacyMessage, legacyResumeAt, clockTickMs]
  );

  // Live clock tick: update every 30s and schedule exact wakeup at nextTransitionAt
  useEffect(() => {
    const syncClock = () => setClockTickMs(Date.now());
    const interval = window.setInterval(syncClock, 30_000);

    let transitionTimer: number | undefined;
    if (resolved.nextTransitionAt) {
      const targetMs = new Date(resolved.nextTransitionAt).getTime();
      const delayMs = targetMs - Date.now() + 250;
      if (delayMs > 0 && delayMs <= 2_147_000_000) {
        transitionTimer = window.setTimeout(syncClock, delayMs);
      } else if (delayMs <= 0) {
        transitionTimer = window.setTimeout(syncClock, 50);
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      if (transitionTimer !== undefined) window.clearTimeout(transitionTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [resolved.nextTransitionAt]);

  // Auto-prune expired disable periods right as the clock passes resumeAt while the tab stays open
  useEffect(() => {
    const { control: pruned, changed } = pruneExpiredOnlineOrderingControl(
      savedControl,
      new Date(clockTickMs)
    );
    const legacyExpired = Boolean(
      legacyPaused && legacyResumeAt && new Date(legacyResumeAt).getTime() <= clockTickMs
    );
    if (changed || legacyExpired) {
      applySavedResponse(pruned, legacyExpired);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockTickMs]);

  function applySavedResponse(next: OnlineOrderingControlConfig, clearedLegacy: boolean) {
    setSavedControl(next);
    setAllDraft(ruleToDraft(next.allOnline, tz));
    setChannelDrafts({
      delivery: ruleToDraft(next.delivery, tz),
      pickup: ruleToDraft(next.pickup, tz),
      asap: ruleToDraft(next.asap, tz),
      preOrder: ruleToDraft(next.preOrder, tz),
    });
    setLimitDraft(controlToLimitDraft(next, tz));
    if (clearedLegacy) {
      setLegacyPaused(false);
      setLegacyMessage(null);
      setLegacyResumeAt(null);
    }
    setClockTickMs(Date.now());
    router.refresh();
  }

  function submitControl(
    payload: {
      allOnline: OrderingToggleRule;
      delivery: OrderingToggleRule;
      pickup: OrderingToggleRule;
      asap: OrderingToggleRule;
      preOrder: OrderingToggleRule;
      preOrderMinLimit: OnlineOrderingControlConfig['preOrderMinLimit'];
      clearLegacyTillPause?: boolean;
    },
    successText: string
  ) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOnlineOrderingControlAction({
        allOnline: payload.allOnline,
        delivery: payload.delivery,
        pickup: payload.pickup,
        asap: payload.asap,
        preOrder: payload.preOrder,
        preOrderMinLimit: payload.preOrderMinLimit,
        clearLegacyTillPause: Boolean(payload.clearLegacyTillPause),
      });

      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }

      applySavedResponse(res.data.control, Boolean(payload.clearLegacyTillPause));
      setFeedback({ type: 'ok', text: successText });
    });
  }

  function draftToRule(draft: RuleDraft, forceDisabled?: boolean): OrderingToggleRule | null {
    const disabled = forceDisabled !== undefined ? forceDisabled : draft.disabled;
    if (!disabled) {
      return { disabled: false, resumeAt: null, message: '' };
    }
    const parsed = parseOptionalLocal(draft.resumeLocal, tz);
    if (!parsed.ok) return null;
    return {
      disabled: true,
      resumeAt: parsed.iso,
      message: draft.message.trim(),
    };
  }

  function handleDisableAll() {
    const nextAll = draftToRule(allDraft, true);
    if (!nextAll) {
      setFeedback({ type: 'err', text: 'Invalid auto-resume date/time for All Online Ordering.' });
      return;
    }
    submitControl(
      {
        allOnline: nextAll,
        delivery: savedControl.delivery,
        pickup: savedControl.pickup,
        asap: savedControl.asap,
        preOrder: savedControl.preOrder,
        preOrderMinLimit: savedControl.preOrderMinLimit,
      },
      nextAll.resumeAt
        ? `All online ordering disabled until ${formatStoreDateTime(nextAll.resumeAt, tz)}. Checkout updated live.`
        : 'All online ordering disabled until manually re-enabled. Checkout updated live.'
    );
  }

  function handleUpdateCollective() {
    const nextAll = draftToRule(allDraft, true);
    if (!nextAll) {
      setFeedback({ type: 'err', text: 'Invalid auto-resume date/time for All Online Ordering.' });
      return;
    }
    submitControl(
      {
        allOnline: nextAll,
        delivery: savedControl.delivery,
        pickup: savedControl.pickup,
        asap: savedControl.asap,
        preOrder: savedControl.preOrder,
        preOrderMinLimit: savedControl.preOrderMinLimit,
      },
      'Collective online ordering settings updated live.'
    );
  }

  function handleEnableAllNow() {
    submitControl(
      {
        allOnline: { disabled: false, resumeAt: null, message: '' },
        delivery: { disabled: false, resumeAt: null, message: '' },
        pickup: { disabled: false, resumeAt: null, message: '' },
        asap: { disabled: false, resumeAt: null, message: '' },
        preOrder: { disabled: false, resumeAt: null, message: '' },
        preOrderMinLimit: savedControl.preOrderMinLimit,
        clearLegacyTillPause: true,
      },
      'Current disable period removed. All online ordering channels are back to normal.'
    );
  }

  function handleSaveIndividual(key: IndividualKey, overrideDisabled?: boolean) {
    const meta = CHANNEL_META.find((m) => m.key === key)!;
    const nextRule = draftToRule(channelDrafts[key], overrideDisabled);
    if (!nextRule) {
      setFeedback({ type: 'err', text: `Invalid auto-resume date/time for ${meta.label}.` });
      return;
    }
    const nextIndividual = {
      delivery: key === 'delivery' ? nextRule : savedControl.delivery,
      pickup: key === 'pickup' ? nextRule : savedControl.pickup,
      asap: key === 'asap' ? nextRule : savedControl.asap,
      preOrder: key === 'preOrder' ? nextRule : savedControl.preOrder,
    };
    const clearLegacy = key === 'asap' && !nextRule.disabled && legacyPaused;
    submitControl(
      {
        allOnline: savedControl.allOnline,
        ...nextIndividual,
        preOrderMinLimit: savedControl.preOrderMinLimit,
        clearLegacyTillPause: clearLegacy,
      },
      nextRule.disabled
        ? nextRule.resumeAt
          ? `${meta.label} disabled until ${formatStoreDateTime(nextRule.resumeAt, tz)}.`
          : `${meta.label} disabled until manually re-enabled.`
        : `${meta.label} enabled live on checkout.`
    );
  }

  function handleSaveAllIndividual() {
    const nextDelivery = draftToRule(channelDrafts.delivery);
    const nextPickup = draftToRule(channelDrafts.pickup);
    const nextAsap = draftToRule(channelDrafts.asap);
    const nextPreOrder = draftToRule(channelDrafts.preOrder);
    if (!nextDelivery || !nextPickup || !nextAsap || !nextPreOrder) {
      setFeedback({ type: 'err', text: 'One or more auto-resume date/time fields are invalid.' });
      return;
    }
    submitControl(
      {
        allOnline: savedControl.allOnline,
        delivery: nextDelivery,
        pickup: nextPickup,
        asap: nextAsap,
        preOrder: nextPreOrder,
        preOrderMinLimit: savedControl.preOrderMinLimit,
        clearLegacyTillPause: !nextAsap.disabled && legacyPaused,
      },
      'Individual online ordering controls saved live.'
    );
  }

  function handleSaveLimit() {
    if (!limitDraft.enabled) {
      submitControl(
        {
          allOnline: savedControl.allOnline,
          delivery: savedControl.delivery,
          pickup: savedControl.pickup,
          asap: savedControl.asap,
          preOrder: savedControl.preOrder,
          preOrderMinLimit: {
            enabled: false,
            minDateTime: null,
            autoDisableAt: null,
            message: limitDraft.message.trim(),
          },
        },
        'Pre-order lower limit disabled.'
      );
      return;
    }

    const parsedMin = parseOptionalLocal(limitDraft.minLocal, tz);
    if (!parsedMin.ok || !parsedMin.iso) {
      setFeedback({
        type: 'err',
        text: 'Please choose a valid earliest allowed pre-order date & time.',
      });
      return;
    }
    const parsedAutoLift = parseOptionalLocal(limitDraft.autoDisableLocal, tz);
    if (!parsedAutoLift.ok) {
      setFeedback({
        type: 'err',
        text: 'Invalid auto-lift date & time for the pre-order lower limit.',
      });
      return;
    }

    submitControl(
      {
        allOnline: savedControl.allOnline,
        delivery: savedControl.delivery,
        pickup: savedControl.pickup,
        asap: savedControl.asap,
        preOrder: savedControl.preOrder,
        preOrderMinLimit: {
          enabled: true,
          minDateTime: parsedMin.iso,
          autoDisableAt: parsedAutoLift.iso,
          message: limitDraft.message.trim(),
        },
      },
      `Pre-order lower limit set to ${formatStoreDateTime(parsedMin.iso, tz)}.`
    );
  }

  function handleClearLimit() {
    submitControl(
      {
        allOnline: savedControl.allOnline,
        delivery: savedControl.delivery,
        pickup: savedControl.pickup,
        asap: savedControl.asap,
        preOrder: savedControl.preOrder,
        preOrderMinLimit: {
          enabled: false,
          minDateTime: null,
          autoDisableAt: null,
          message: '',
        },
      },
      'Pre-order date & time lower limit cleared.'
    );
  }

  function handleClearLegacyPause() {
    submitControl(
      {
        allOnline: savedControl.allOnline,
        delivery: savedControl.delivery,
        pickup: savedControl.pickup,
        asap: savedControl.asap,
        preOrder: savedControl.preOrder,
        preOrderMinLimit: savedControl.preOrderMinLimit,
        clearLegacyTillPause: true,
      },
      'Legacy Till ASAP pause cleared.'
    );
  }

  const anyRestrictionActive =
    resolved.masterDisabled ||
    resolved.deliveryDisabled ||
    resolved.pickupDisabled ||
    resolved.asapDisabled ||
    resolved.preOrderDisabled ||
    resolved.legacyTillAsapPaused;

  const hasAnyStoredDisableData =
    ruleHasStoredData(savedControl.allOnline) ||
    ruleHasStoredData(savedControl.delivery) ||
    ruleHasStoredData(savedControl.pickup) ||
    ruleHasStoredData(savedControl.asap) ||
    ruleHasStoredData(savedControl.preOrder) ||
    Boolean(allDraft.resumeLocal || allDraft.message.trim()) ||
    legacyPaused;

  const summaryItems = [
    {
      key: 'allOnline',
      label: 'All Online',
      isRestricted: resolved.allOnlineDisabled,
      sub: resolved.allOnlineDisabled
        ? resolved.overallResumeAt
          ? `Until ${formatStoreDateTime(resolved.overallResumeAt, tz)}`
          : 'Manual resume'
        : resolved.rules.allOnline.autoResumed
          ? 'Auto-resumed'
          : 'Accepting orders',
    },
    {
      key: 'delivery',
      label: 'Delivery',
      isRestricted: resolved.deliveryDisabled,
      sub: resolved.masterDisabled
        ? 'Paused by Master'
        : resolved.rules.delivery.disabled
          ? resolved.rules.delivery.resumeAt
            ? `Until ${formatStoreDateTime(resolved.rules.delivery.resumeAt, tz)}`
            : 'Disabled'
          : resolved.rules.delivery.autoResumed
            ? 'Auto-resumed'
            : 'Enabled',
    },
    {
      key: 'pickup',
      label: 'Pickup',
      isRestricted: resolved.pickupDisabled,
      sub: resolved.masterDisabled
        ? 'Paused by Master'
        : resolved.rules.pickup.disabled
          ? resolved.rules.pickup.resumeAt
            ? `Until ${formatStoreDateTime(resolved.rules.pickup.resumeAt, tz)}`
            : 'Disabled'
          : resolved.rules.pickup.autoResumed
            ? 'Auto-resumed'
            : 'Enabled',
    },
    {
      key: 'asap',
      label: 'ASAP',
      isRestricted: resolved.asapDisabled,
      sub: resolved.masterDisabled
        ? 'Paused by Master'
        : resolved.rules.asap.disabled
          ? resolved.rules.asap.resumeAt
            ? `Until ${formatStoreDateTime(resolved.rules.asap.resumeAt, tz)}`
            : 'Disabled'
          : resolved.legacyTillAsapPaused
            ? 'Paused via Till'
            : resolved.rules.asap.autoResumed
              ? 'Auto-resumed'
              : 'Enabled',
    },
    {
      key: 'preOrder',
      label: 'Pre-Order',
      isRestricted: resolved.preOrderDisabled,
      sub: resolved.masterDisabled
        ? 'Paused by Master'
        : resolved.rules.preOrder.disabled
          ? resolved.rules.preOrder.resumeAt
            ? `Until ${formatStoreDateTime(resolved.rules.preOrder.resumeAt, tz)}`
            : 'Disabled'
          : resolved.rules.preOrder.autoResumed
            ? 'Auto-resumed'
            : 'Enabled',
    },
    {
      key: 'preOrderMinLimit',
      label: 'Pre-Order Min',
      isRestricted: resolved.preOrderMinLimit.active,
      tone: resolved.preOrderMinLimit.active ? 'warn' : 'ok',
      sub:
        resolved.preOrderMinLimit.active && resolved.preOrderMinLimit.minDateTime
          ? `From ${formatStoreDateTime(resolved.preOrderMinLimit.minDateTime, tz)}`
          : resolved.preOrderMinLimit.autoLifted
            ? 'Auto-lifted'
            : resolved.preOrderMinLimit.expired
              ? 'Reached / lifted'
              : 'No lower limit',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Live Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium',
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          )}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Store Clock & Effective Summary Strip */}
      <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-char">
              Live Checkout Status
            </h2>
            <p className="text-xs text-smoke">
              Store time ({tz}):{' '}
              <span className="font-mono font-semibold text-char tabular-nums">
                {formatStoreDateTime(new Date(clockTickMs), tz)}
              </span>
              {savedControl.updatedAt && (
                <>
                  {' '}
                  · Last updated {formatStoreDateTime(savedControl.updatedAt, tz)}
                  {savedControl.updatedBy ? ` by ${savedControl.updatedBy}` : ''}
                </>
              )}
            </p>
          </div>
          {resolved.nextTransitionAt && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/20 px-3 py-1 font-mono text-[11px] font-bold text-char">
              <Clock className="h-3.5 w-3.5 text-ember" />
              Next auto-change: {formatStoreDateTime(resolved.nextTransitionAt, tz)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {summaryItems.map((item) => {
            const isWarn = item.tone === 'warn';
            const isBlocked = item.isRestricted && !isWarn;
            return (
              <div
                key={item.key}
                data-testid={`ordering-status-${item.key}`}
                className={cn(
                  'rounded-xl border p-3',
                  isBlocked
                    ? 'border-chilli/30 bg-chilli/5'
                    : isWarn
                      ? 'border-saffron/60 bg-saffron/15'
                      : 'border-herb/25 bg-herb/5'
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-smoke">
                    {item.label}
                  </span>
                  <span
                    className={cn(
                      'rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                      isBlocked
                        ? 'bg-chilli text-cream'
                        : isWarn
                          ? 'bg-char text-saffron'
                          : 'bg-herb text-cream'
                    )}
                  >
                    {isBlocked ? 'OFF' : isWarn ? 'LIMIT' : 'ON'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-char leading-snug">{item.sub}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legacy Till Quick-Pause Notice */}
      {legacyPaused && resolved.legacyTillAsapPaused && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-saffron/60 bg-saffron/15 px-5 py-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-ember mt-0.5" />
            <div>
              <p className="text-sm font-bold text-char">
                Till Quick-Pause is Currently Active (ASAP Paused)
              </p>
              <p className="text-xs text-char/80">
                {legacyMessage || 'ASAP ordering was paused from the Till or Store Settings.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={handleClearLegacyPause}
            className="inline-flex items-center gap-1.5 rounded-xl bg-char px-4 py-2 text-xs font-bold text-saffron hover:bg-ember hover:text-cream disabled:opacity-60 cursor-pointer"
          >
            <PlayCircle className="h-4 w-4" />
            Clear Till Pause
          </button>
        </div>
      )}

      {/* 1. Collective Master Control Card */}
      <section
        data-testid="collective-card"
        className={cn(
          'rounded-2xl border-2 p-6 shadow-xs space-y-5',
          resolved.masterDisabled
            ? 'border-chilli/40 bg-chilli/[0.03]'
            : 'border-border-warm bg-white'
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Power
                className={cn('h-5 w-5', resolved.masterDisabled ? 'text-chilli' : 'text-ember')}
              />
              <h2 className="font-display text-xl font-bold text-char">
                All Online Ordering — One-Go Switch
              </h2>
            </div>
            <p className="text-xs text-smoke">
              Disable or re-enable Delivery, Pickup, ASAP, and Pre-Order together in a single click.
              Storefront, menu, and item pages stay completely visible — only{' '}
              <span className="font-mono font-semibold text-char">/checkout</span> displays the
              unavailable notice. In-store Till/POS is unaffected.
            </p>
          </div>
          <span
            className={cn(
              'rounded-full px-3 py-1 font-mono text-xs font-bold uppercase',
              resolved.masterDisabled
                ? 'bg-chilli text-cream'
                : resolved.rules.allOnline.autoResumed
                  ? 'bg-herb/15 text-herb'
                  : 'bg-herb/15 text-herb'
            )}
          >
            {resolved.masterDisabled
              ? 'Master Pause Active'
              : resolved.rules.allOnline.autoResumed
                ? 'Auto-Resumed'
                : 'Open'}
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="collective-resume-input"
              className="block text-xs font-semibold text-smoke"
            >
              Auto-Resume Date &amp; Time (Optional · {tz})
            </label>
            <input
              id="collective-resume-input"
              data-testid="collective-resume-input"
              type="datetime-local"
              value={allDraft.resumeLocal}
              onChange={(e) => setAllDraft((prev) => ({ ...prev, resumeLocal: e.target.value }))}
              className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-mono text-char focus:border-ember focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '+30m', fn: () => computePresetLocal(30, tz) },
                { label: '+1h', fn: () => computePresetLocal(60, tz) },
                { label: '+2h', fn: () => computePresetLocal(120, tz) },
                { label: 'Tomorrow 11:00 AM', fn: () => computeTomorrow11amLocal(tz) },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setAllDraft((prev) => ({ ...prev, resumeLocal: preset.fn() }))}
                  className="rounded-lg border border-border-warm bg-cream/70 px-2.5 py-1 text-[11px] font-semibold text-char hover:border-ember hover:text-ember cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
              {allDraft.resumeLocal && (
                <button
                  type="button"
                  onClick={() => setAllDraft((prev) => ({ ...prev, resumeLocal: '' }))}
                  className="rounded-lg border border-border-warm bg-white px-2.5 py-1 text-[11px] font-semibold text-smoke hover:text-chilli cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="text-[11px] text-smoke">
              Leave blank to keep disabled until you manually re-enable. If set, online ordering
              automatically re-enables at that exact date &amp; time unless you enable it earlier.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="collective-message-input"
              className="block text-xs font-semibold text-smoke"
            >
              Customer Checkout Notice Message (Optional)
            </label>
            <textarea
              id="collective-message-input"
              data-testid="collective-message-input"
              rows={3}
              maxLength={500}
              value={allDraft.message}
              onChange={(e) => setAllDraft((prev) => ({ ...prev, message: e.target.value }))}
              placeholder="e.g. We're at full capacity right now — online ordering will resume shortly. Call us or visit in-store!"
              className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-warm pt-4">
          {(anyRestrictionActive || hasAnyStoredDisableData) && (
            <button
              type="button"
              data-testid="collective-enable-all-btn"
              disabled={isPending}
              onClick={handleEnableAllNow}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer',
                anyRestrictionActive
                  ? 'bg-herb text-cream hover:brightness-110'
                  : 'border border-border-warm bg-white text-smoke hover:border-chilli hover:text-chilli'
              )}
            >
              {anyRestrictionActive ? (
                <PlayCircle className="h-4 w-4" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {isPending
                ? 'Updating…'
                : anyRestrictionActive
                  ? 'Remove Current Disable Period & Enable All'
                  : 'Clear Previous Disable Data'}
            </button>
          )}

          {resolved.masterDisabled ? (
            <button
              type="button"
              data-testid="collective-update-btn"
              disabled={isPending}
              onClick={handleUpdateCollective}
              className="inline-flex items-center gap-2 rounded-xl bg-char px-5 py-2.5 text-sm font-bold text-saffron hover:bg-ember hover:text-cream disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {isPending ? 'Saving…' : 'Update Collective Settings'}
            </button>
          ) : (
            <button
              type="button"
              data-testid="collective-disable-btn"
              disabled={isPending}
              onClick={handleDisableAll}
              className="inline-flex items-center gap-2 rounded-xl bg-chilli px-5 py-2.5 text-sm font-bold text-cream shadow-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              {isPending ? 'Disabling…' : 'Disable All Online Ordering'}
            </button>
          )}
        </div>
      </section>

      {/* 2. Individual Channel & Timing Controls (2x2 Grid) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-char">
              Individual Channel &amp; Timing Controls
            </h2>
            <p className="text-xs text-smoke">
              Toggle each option independently with its own optional auto-resume date/time and
              checkout message.
            </p>
          </div>
          <button
            type="button"
            data-testid="save-all-individual-btn"
            disabled={isPending}
            onClick={handleSaveAllIndividual}
            className="inline-flex items-center gap-2 rounded-xl border border-border-warm bg-white px-4 py-2 text-xs font-bold text-char hover:border-ember hover:text-ember disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Save All Individual Changes
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {CHANNEL_META.map(({ key, label, description, icon: Icon, defaultMsgPlaceholder }) => {
            const draft = channelDrafts[key];
            const status = resolved.rules[key];
            const effectivelyDisabledByMaster = resolved.masterDisabled;
            const showEnableNow =
              status.disabled ||
              ruleHasStoredData(savedControl[key]) ||
              (key === 'asap' && resolved.legacyTillAsapPaused);

            return (
              <div
                key={key}
                data-testid={`channel-card-${key}`}
                className={cn(
                  'rounded-2xl border p-5 shadow-xs space-y-4',
                  status.disabled
                    ? 'border-chilli/35 bg-chilli/[0.025]'
                    : 'border-border-warm bg-white'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={cn(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        status.disabled
                          ? 'bg-chilli/15 text-chilli'
                          : effectivelyDisabledByMaster
                            ? 'bg-saffron/25 text-char'
                            : 'bg-ember/10 text-ember'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-char leading-tight">
                        {label}
                      </h3>
                      <p className="text-xs text-smoke mt-0.5">{description}</p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                      effectivelyDisabledByMaster
                        ? 'bg-saffron/30 text-char'
                        : status.disabled
                          ? 'bg-chilli text-cream'
                          : 'bg-herb/15 text-herb'
                    )}
                  >
                    {effectivelyDisabledByMaster
                      ? 'Master OFF'
                      : status.disabled
                        ? 'Disabled'
                        : status.autoResumed
                          ? 'Auto-Resumed'
                          : 'Enabled'}
                  </span>
                </div>

                {/* Toggle checkbox */}
                <label className="flex items-center justify-between gap-3 rounded-xl border border-border-warm bg-cream/60 px-3.5 py-2.5 text-xs font-bold text-char cursor-pointer">
                  <span>Disable {label} on Checkout</span>
                  <input
                    type="checkbox"
                    data-testid={`channel-toggle-${key}`}
                    checked={draft.disabled}
                    onChange={(e) =>
                      setChannelDrafts((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], disabled: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-chilli"
                  />
                </label>

                <div className="space-y-2">
                  <label
                    htmlFor={`channel-resume-${key}`}
                    className="block text-[11px] font-semibold text-smoke"
                  >
                    Auto-Resume Date &amp; Time (Optional · {tz})
                  </label>
                  <input
                    id={`channel-resume-${key}`}
                    data-testid={`channel-resume-${key}`}
                    type="datetime-local"
                    disabled={!draft.disabled}
                    value={draft.resumeLocal}
                    onChange={(e) =>
                      setChannelDrafts((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], resumeLocal: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-mono text-char disabled:opacity-50 focus:border-ember focus:outline-none"
                  />
                  {draft.disabled && (
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: '+30m', fn: () => computePresetLocal(30, tz) },
                        { label: '+1h', fn: () => computePresetLocal(60, tz) },
                        { label: '+2h', fn: () => computePresetLocal(120, tz) },
                        { label: 'Tomorrow 11:00', fn: () => computeTomorrow11amLocal(tz) },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], resumeLocal: preset.fn() },
                            }))
                          }
                          className="rounded-lg border border-border-warm bg-cream/70 px-2 py-0.5 text-[10px] font-semibold text-char hover:border-ember hover:text-ember cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                      {draft.resumeLocal && (
                        <button
                          type="button"
                          onClick={() =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], resumeLocal: '' },
                            }))
                          }
                          className="rounded-lg border border-border-warm bg-white px-2 py-0.5 text-[10px] font-semibold text-smoke hover:text-chilli cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`channel-message-${key}`}
                    className="block text-[11px] font-semibold text-smoke"
                  >
                    Custom Checkout Message (Optional)
                  </label>
                  <input
                    id={`channel-message-${key}`}
                    data-testid={`channel-message-${key}`}
                    type="text"
                    maxLength={500}
                    value={draft.message}
                    onChange={(e) =>
                      setChannelDrafts((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], message: e.target.value },
                      }))
                    }
                    placeholder={defaultMsgPlaceholder}
                    className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs text-char focus:border-ember focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-warm pt-3">
                  {showEnableNow && (
                    <button
                      type="button"
                      data-testid={`channel-enable-now-${key}`}
                      disabled={isPending}
                      onClick={() => handleSaveIndividual(key, false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-herb px-3.5 py-2 text-xs font-bold text-cream hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      {status.disabled ? 'Remove Period & Enable' : 'Clear Saved Data'}
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid={`channel-save-${key}`}
                    disabled={isPending}
                    onClick={() => handleSaveIndividual(key)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save {label}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Pre-Order Date & Time Lower Limit Card */}
      <section
        data-testid="preorder-limit-card"
        className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-ember" />
              <h2 className="font-display text-xl font-bold text-char">
                Pre-Order Date &amp; Time Lower Limit
              </h2>
            </div>
            <p className="text-xs text-smoke">
              Prevent customers from scheduling pre-orders earlier than a chosen date &amp; time.
              Optionally set an auto-lift timestamp so the limit turns off automatically.
            </p>
          </div>
          <span
            className={cn(
              'rounded-full px-3 py-1 font-mono text-xs font-bold uppercase',
              resolved.preOrderMinLimit.active
                ? 'bg-saffron/30 text-char'
                : 'bg-cream-deep text-smoke'
            )}
          >
            {resolved.preOrderMinLimit.active
              ? 'Limit Active'
              : resolved.preOrderMinLimit.autoLifted
                ? 'Auto-Lifted'
                : resolved.preOrderMinLimit.expired
                  ? 'Passed / Inactive'
                  : 'No Lower Limit'}
          </span>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-border-warm bg-cream/60 px-4 py-3 text-xs font-bold text-char cursor-pointer">
          <span>Enforce Earliest Allowed Pre-Order Date &amp; Time</span>
          <input
            type="checkbox"
            data-testid="preorder-limit-toggle"
            checked={limitDraft.enabled}
            onChange={(e) => setLimitDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="h-4 w-4 accent-ember"
          />
        </label>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="preorder-limit-min-input"
              className="block text-xs font-semibold text-smoke"
            >
              Earliest Allowed Pre-Order Date &amp; Time ({tz}) *
            </label>
            <input
              id="preorder-limit-min-input"
              data-testid="preorder-limit-min-input"
              type="datetime-local"
              disabled={!limitDraft.enabled}
              value={limitDraft.minLocal}
              onChange={(e) => setLimitDraft((prev) => ({ ...prev, minLocal: e.target.value }))}
              className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-mono text-char disabled:opacity-50 focus:border-ember focus:outline-none"
            />
            {limitDraft.enabled && (
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '+2h', fn: () => computePresetLocal(120, tz) },
                  { label: '+4h', fn: () => computePresetLocal(240, tz) },
                  { label: 'Tomorrow 11:00 AM', fn: () => computeTomorrow11amLocal(tz) },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setLimitDraft((prev) => ({ ...prev, minLocal: preset.fn() }))
                    }
                    className="rounded-lg border border-border-warm bg-cream/70 px-2.5 py-1 text-[11px] font-semibold text-char hover:border-ember hover:text-ember cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="preorder-limit-autolift-input"
              className="block text-xs font-semibold text-smoke"
            >
              Auto-Lift Limit At Date &amp; Time (Optional · {tz})
            </label>
            <input
              id="preorder-limit-autolift-input"
              data-testid="preorder-limit-autolift-input"
              type="datetime-local"
              disabled={!limitDraft.enabled}
              value={limitDraft.autoDisableLocal}
              onChange={(e) =>
                setLimitDraft((prev) => ({ ...prev, autoDisableLocal: e.target.value }))
              }
              className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm font-mono text-char disabled:opacity-50 focus:border-ember focus:outline-none"
            />
            <p className="text-[11px] text-smoke">
              Optional. After this timestamp, the lower limit disables automatically unless you
              clear it sooner.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="preorder-limit-message-input"
            className="block text-xs font-semibold text-smoke"
          >
            Checkout Notice Message (Optional)
          </label>
          <input
            id="preorder-limit-message-input"
            data-testid="preorder-limit-message-input"
            type="text"
            maxLength={500}
            value={limitDraft.message}
            onChange={(e) => setLimitDraft((prev) => ({ ...prev, message: e.target.value }))}
            placeholder="e.g. Pre-orders are temporarily available from tomorrow onwards due to a catering event."
            className="w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-warm pt-4">
          {(savedControl.preOrderMinLimit.enabled || limitDraft.enabled) && (
            <button
              type="button"
              data-testid="preorder-limit-clear-btn"
              disabled={isPending}
              onClick={handleClearLimit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-white px-4 py-2.5 text-xs font-bold text-smoke hover:border-chilli hover:text-chilli disabled:opacity-60 cursor-pointer"
            >
              Clear Lower Limit Now
            </button>
          )}
          <button
            type="button"
            data-testid="preorder-limit-save-btn"
            disabled={isPending}
            onClick={handleSaveLimit}
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:bg-ember-dark disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {isPending ? 'Saving…' : 'Save Pre-Order Limit'}
          </button>
        </div>
      </section>
    </div>
  );
}
