import { describe, expect, it } from 'vitest';
import {
  formatDateTimeLocalInTz,
  parseDateTimeLocalInTz,
  formatDateTimeLocalBrowser,
} from '@/lib/time';
import {
  DEFAULT_ONLINE_ORDERING_CONTROL,
  isWithinDeliveryWindow,
  parseOnlineOrderingControl,
  pruneExpiredOnlineOrderingControl,
  resolveOnlineOrderingState,
  validateWebOrderAgainstOrderingState,
  type OnlineOrderingControlConfig,
} from '@/lib/online-ordering';

function makeControl(
  overrides: Partial<OnlineOrderingControlConfig> = {}
): OnlineOrderingControlConfig {
  return {
    ...DEFAULT_ONLINE_ORDERING_CONTROL,
    allOnline: { ...DEFAULT_ONLINE_ORDERING_CONTROL.allOnline },
    delivery: { ...DEFAULT_ONLINE_ORDERING_CONTROL.delivery },
    pickup: { ...DEFAULT_ONLINE_ORDERING_CONTROL.pickup },
    asap: { ...DEFAULT_ONLINE_ORDERING_CONTROL.asap },
    preOrder: { ...DEFAULT_ONLINE_ORDERING_CONTROL.preOrder },
    preOrderMinLimit: { ...DEFAULT_ONLINE_ORDERING_CONTROL.preOrderMinLimit },
    ...overrides,
  };
}

describe('timezone datetime-local helpers', () => {
  it('round-trips AEDT (UTC+11) wall-clock time accurately', () => {
    // 2026-12-25 18:30 AEDT === 2026-12-25 07:30 UTC
    const parsed = parseDateTimeLocalInTz('2026-12-25T18:30', 'Australia/Sydney');
    expect(parsed).not.toBeNull();
    expect(parsed!.toISOString()).toBe('2026-12-25T07:30:00.000Z');
    expect(formatDateTimeLocalInTz(parsed!, 'Australia/Sydney')).toBe('2026-12-25T18:30');
  });

  it('round-trips AEST (UTC+10) wall-clock time accurately', () => {
    // 2026-07-15 18:30 AEST === 2026-07-15 08:30 UTC
    const parsed = parseDateTimeLocalInTz('2026-07-15T18:30', 'Australia/Sydney');
    expect(parsed).not.toBeNull();
    expect(parsed!.toISOString()).toBe('2026-07-15T08:30:00.000Z');
    expect(formatDateTimeLocalInTz(parsed!, 'Australia/Sydney')).toBe('2026-07-15T18:30');
  });

  it('handles UTC and rejects invalid calendar dates', () => {
    const parsedUtc = parseDateTimeLocalInTz('2026-03-10T09:15', 'UTC');
    expect(parsedUtc?.toISOString()).toBe('2026-03-10T09:15:00.000Z');
    expect(parseDateTimeLocalInTz('2026-02-30T10:00', 'Australia/Sydney')).toBeNull();
    expect(parseDateTimeLocalInTz('not-a-date', 'Australia/Sydney')).toBeNull();
    expect(parseDateTimeLocalInTz('', 'Australia/Sydney')).toBeNull();
  });

  it('supports optional seconds in parseDateTimeLocalInTz', () => {
    const parsed = parseDateTimeLocalInTz('2026-12-25T18:30:45', 'UTC');
    expect(parsed?.toISOString()).toBe('2026-12-25T18:30:45.000Z');
  });

  it('formats browser datetime-local strings cleanly', () => {
    const d = new Date(2026, 11, 25, 9, 5, 0);
    expect(formatDateTimeLocalBrowser(d)).toBe('2026-12-25T09:05');
    expect(formatDateTimeLocalBrowser('invalid')).toBe('');
  });
});

describe('parseOnlineOrderingControl', () => {
  it('returns safe all-enabled defaults for missing or malformed input', () => {
    const fromNull = parseOnlineOrderingControl(null);
    expect(fromNull.allOnline.disabled).toBe(false);
    expect(fromNull.delivery.disabled).toBe(false);
    expect(fromNull.pickup.disabled).toBe(false);
    expect(fromNull.asap.disabled).toBe(false);
    expect(fromNull.preOrder.disabled).toBe(false);
    expect(fromNull.preOrderMinLimit.enabled).toBe(false);
  });

  it('sanitizes messages, strips invalid timestamps, and clears resumeAt when enabled', () => {
    const parsed = parseOnlineOrderingControl({
      allOnline: {
        disabled: false,
        resumeAt: '2026-12-25T12:00:00Z',
        message: '  hi  ',
      },
      delivery: {
        disabled: true,
        resumeAt: 'invalid-date',
        message: 'x'.repeat(600),
      },
      preOrderMinLimit: {
        enabled: true,
        minDateTime: 'invalid',
        autoDisableAt: '2026-12-26T00:00:00Z',
        message: '  Wait until tomorrow  ',
      },
      updatedBy: '  Admin User  ',
    });

    expect(parsed.allOnline.resumeAt).toBeNull();
    expect(parsed.allOnline.message).toBe('hi');
    expect(parsed.delivery.disabled).toBe(true);
    expect(parsed.delivery.resumeAt).toBeNull();
    expect(parsed.delivery.message.length).toBe(500);
    expect(parsed.preOrderMinLimit.enabled).toBe(false);
    expect(parsed.preOrderMinLimit.message).toBe('Wait until tomorrow');
    expect(parsed.updatedBy).toBe('Admin User');
  });
});

describe('resolveOnlineOrderingState', () => {
  const baseNow = new Date('2026-12-25T10:00:00.000Z');

  it('resolves all enabled by default', () => {
    const state = resolveOnlineOrderingState(DEFAULT_ONLINE_ORDERING_CONTROL, null, baseNow);
    expect(state.allOnlineDisabled).toBe(false);
    expect(state.deliveryDisabled).toBe(false);
    expect(state.pickupDisabled).toBe(false);
    expect(state.asapDisabled).toBe(false);
    expect(state.preOrderDisabled).toBe(false);
    expect(state.preOrderMinLimit.active).toBe(false);
    expect(state.nextTransitionAt).toBeNull();
  });

  it('enforces master disable and auto-resumes at exact resumeAt timestamp', () => {
    const config = makeControl({
      allOnline: {
        disabled: true,
        resumeAt: '2026-12-25T11:00:00.000Z',
        message: 'Closed for oven cleaning',
      },
    });

    const before = resolveOnlineOrderingState(config, null, new Date('2026-12-25T10:59:59.000Z'));
    expect(before.allOnlineDisabled).toBe(true);
    expect(before.masterDisabled).toBe(true);
    expect(before.deliveryDisabled).toBe(true);
    expect(before.pickupDisabled).toBe(true);
    expect(before.asapDisabled).toBe(true);
    expect(before.preOrderDisabled).toBe(true);
    expect(before.overallBannerMessage).toBe('Closed for oven cleaning');
    expect(before.overallResumeAt).toBe('2026-12-25T11:00:00.000Z');
    expect(before.nextTransitionAt).toBe('2026-12-25T11:00:00.000Z');

    const atExact = resolveOnlineOrderingState(config, null, new Date('2026-12-25T11:00:00.000Z'));
    expect(atExact.allOnlineDisabled).toBe(false);
    expect(atExact.masterDisabled).toBe(false);
    expect(atExact.rules.allOnline.autoResumed).toBe(true);
    expect(atExact.rules.allOnline.configuredDisabled).toBe(true);
    expect(atExact.rules.allOnline.resumeAt).toBeNull();
    expect(atExact.rules.allOnline.message).toBe('');
    expect(atExact.overallBannerMessage).toBe('');
    expect(atExact.overallResumeAt).toBeNull();
    expect(atExact.nextTransitionAt).toBeNull();

    // Persistent prune helper wipes expired date & message while keeping future active rules intact
    const mixed = makeControl({
      allOnline: {
        disabled: true,
        resumeAt: '2026-12-25T11:00:00.000Z',
        message: 'Happy Holidays!',
      },
      delivery: {
        disabled: true,
        resumeAt: '2026-12-25T15:00:00.000Z',
        message: 'No drivers yet',
      },
      pickup: {
        disabled: false,
        resumeAt: null,
        message: 'Stale leftover note',
      },
    });
    const pruned = pruneExpiredOnlineOrderingControl(
      mixed,
      new Date('2026-12-25T11:00:00.000Z')
    );
    expect(pruned.changed).toBe(true);
    expect(pruned.control.allOnline).toEqual({ disabled: false, resumeAt: null, message: '' });
    expect(pruned.control.pickup).toEqual({ disabled: false, resumeAt: null, message: '' });
    expect(pruned.control.delivery).toEqual({
      disabled: true,
      resumeAt: '2026-12-25T15:00:00.000Z',
      message: 'No drivers yet',
    });
  });

  it('marks allOnlineDisabled when both Delivery and Pickup are individually disabled', () => {
    const config = makeControl({
      delivery: {
        disabled: true,
        resumeAt: '2026-12-25T12:00:00.000Z',
        message: 'No drivers',
      },
      pickup: {
        disabled: true,
        resumeAt: '2026-12-25T11:30:00.000Z',
        message: 'Counter busy',
      },
    });

    const state = resolveOnlineOrderingState(config, null, baseNow);
    expect(state.allOnlineDisabled).toBe(true);
    expect(state.masterDisabled).toBe(false);
    expect(state.overallResumeAt).toBe('2026-12-25T11:30:00.000Z');
    expect(state.overallBannerMessage).toContain('No drivers');
    expect(state.overallBannerMessage).toContain('Counter busy');

    // Once pickup auto-resumes, online ordering is partially open again
    const afterPickupResumes = resolveOnlineOrderingState(
      config,
      null,
      new Date('2026-12-25T11:30:00.000Z')
    );
    expect(afterPickupResumes.allOnlineDisabled).toBe(false);
    expect(afterPickupResumes.pickupDisabled).toBe(false);
    expect(afterPickupResumes.deliveryDisabled).toBe(true);
  });

  it('marks allOnlineDisabled when both ASAP and Pre-Order are disabled', () => {
    const config = makeControl({
      asap: { disabled: true, resumeAt: null, message: 'No ASAP' },
      preOrder: { disabled: true, resumeAt: '2026-12-25T14:00:00.000Z', message: 'No Pre-Order' },
    });
    const state = resolveOnlineOrderingState(config, null, baseNow);
    expect(state.allOnlineDisabled).toBe(true);
    expect(state.overallResumeAt).toBe('2026-12-25T14:00:00.000Z');
  });

  it('handles pre-order lower limit active, expired, and auto-lifted states', () => {
    const config = makeControl({
      preOrderMinLimit: {
        enabled: true,
        minDateTime: '2026-12-26T00:00:00.000Z',
        autoDisableAt: '2026-12-25T15:00:00.000Z',
        message: 'Catering rush',
      },
    });

    const active = resolveOnlineOrderingState(config, null, baseNow);
    expect(active.preOrderMinLimit.active).toBe(true);
    expect(active.nextTransitionAt).toBe('2026-12-25T15:00:00.000Z');

    const lifted = resolveOnlineOrderingState(config, null, new Date('2026-12-25T15:00:00.000Z'));
    expect(lifted.preOrderMinLimit.active).toBe(false);
    expect(lifted.preOrderMinLimit.autoLifted).toBe(true);

    const noAutoLift = makeControl({
      preOrderMinLimit: {
        enabled: true,
        minDateTime: '2026-12-25T12:00:00.000Z',
        autoDisableAt: null,
        message: '',
      },
    });
    const expired = resolveOnlineOrderingState(
      noAutoLift,
      null,
      new Date('2026-12-25T12:00:00.000Z')
    );
    expect(expired.preOrderMinLimit.active).toBe(false);
    expect(expired.preOrderMinLimit.expired).toBe(true);
  });

  it('remains compatible with legacy Store.onlinePaused for ASAP orders', () => {
    const state = resolveOnlineOrderingState(
      DEFAULT_ONLINE_ORDERING_CONTROL,
      {
        onlinePaused: true,
        pauseMessage: 'Till pause active',
        pauseResumeAt: '2026-12-25T10:30:00.000Z',
      },
      baseNow
    );
    expect(state.asapDisabled).toBe(true);
    expect(state.legacyTillAsapPaused).toBe(true);
    expect(state.preOrderDisabled).toBe(false);
    expect(state.allOnlineDisabled).toBe(false);
    expect(state.nextTransitionAt).toBe('2026-12-25T10:30:00.000Z');

    const after = resolveOnlineOrderingState(
      DEFAULT_ONLINE_ORDERING_CONTROL,
      {
        onlinePaused: true,
        pauseMessage: 'Till pause active',
        pauseResumeAt: '2026-12-25T10:30:00.000Z',
      },
      new Date('2026-12-25T10:30:00.000Z')
    );
    expect(after.asapDisabled).toBe(false);
    expect(after.legacyTillAsapPaused).toBe(false);
  });
});

describe('validateWebOrderAgainstOrderingState', () => {
  const now = new Date('2026-12-25T10:00:00.000Z');
  const tz = 'Australia/Sydney';

  it('returns proper error codes for each restriction', () => {
    const allState = resolveOnlineOrderingState(
      makeControl({
        allOnline: { disabled: true, resumeAt: '2026-12-25T12:00:00.000Z', message: 'Maintenance' },
      }),
      null,
      now
    );
    const allCheck = validateWebOrderAgainstOrderingState(
      allState,
      { fulfilment: 'PICKUP', timing: 'ASAP' },
      tz
    );
    expect(allCheck.ok).toBe(false);
    if (!allCheck.ok) {
      expect(allCheck.code).toBe('ALL_DISABLED');
      expect(allCheck.message).toContain('Maintenance');
      expect(allCheck.message).toContain('Expected back:');
    }

    const deliveryState = resolveOnlineOrderingState(
      makeControl({ delivery: { disabled: true, resumeAt: null, message: 'No driver' } }),
      null,
      now
    );
    expect(
      validateWebOrderAgainstOrderingState(deliveryState, { fulfilment: 'DELIVERY', timing: 'ASAP' }, tz)
    ).toMatchObject({ ok: false, code: 'DELIVERY_DISABLED' });
    expect(
      validateWebOrderAgainstOrderingState(deliveryState, { fulfilment: 'PICKUP', timing: 'ASAP' }, tz)
    ).toEqual({ ok: true });

    const pickupState = resolveOnlineOrderingState(
      makeControl({ pickup: { disabled: true, resumeAt: null, message: 'No pickup' } }),
      null,
      now
    );
    expect(
      validateWebOrderAgainstOrderingState(pickupState, { fulfilment: 'PICKUP', timing: 'ASAP' }, tz)
    ).toMatchObject({ ok: false, code: 'PICKUP_DISABLED' });

    const asapState = resolveOnlineOrderingState(
      makeControl({ asap: { disabled: true, resumeAt: null, message: 'No ASAP' } }),
      null,
      now
    );
    expect(
      validateWebOrderAgainstOrderingState(asapState, { fulfilment: 'PICKUP', timing: 'ASAP' }, tz)
    ).toMatchObject({ ok: false, code: 'ASAP_DISABLED' });

    const preOrderState = resolveOnlineOrderingState(
      makeControl({ preOrder: { disabled: true, resumeAt: null, message: 'No Pre-Order' } }),
      null,
      now
    );
    expect(
      validateWebOrderAgainstOrderingState(
        preOrderState,
        { fulfilment: 'PICKUP', timing: 'SCHEDULED', scheduledFor: new Date('2026-12-26T10:00:00.000Z') },
        tz
      )
    ).toMatchObject({ ok: false, code: 'PREORDER_DISABLED' });

    const minLimitState = resolveOnlineOrderingState(
      makeControl({
        preOrderMinLimit: {
          enabled: true,
          minDateTime: '2026-12-26T10:00:00.000Z',
          autoDisableAt: null,
          message: 'Starts tomorrow',
        },
      }),
      null,
      now
    );
    expect(
      validateWebOrderAgainstOrderingState(
        minLimitState,
        { fulfilment: 'PICKUP', timing: 'SCHEDULED', scheduledFor: new Date('2026-12-26T09:59:00.000Z') },
        tz
      )
    ).toMatchObject({ ok: false, code: 'PREORDER_BEFORE_MIN' });
    expect(
      validateWebOrderAgainstOrderingState(
        minLimitState,
        { fulfilment: 'PICKUP', timing: 'SCHEDULED', scheduledFor: new Date('2026-12-26T10:00:00.000Z') },
        tz
      )
    ).toEqual({ ok: true });
  });
});

describe('isWithinDeliveryWindow (5:00 PM – 9:00 PM only)', () => {
  const tz = 'Australia/Sydney';

  it('allows delivery between 5:00 PM and 8:59 PM local time', () => {
    const at5pm = parseDateTimeLocalInTz('2026-12-25T17:00', tz)!;
    const at730pm = parseDateTimeLocalInTz('2026-12-25T19:30', tz)!;
    const at859pm = parseDateTimeLocalInTz('2026-12-25T20:59', tz)!;
    expect(isWithinDeliveryWindow(at5pm, tz)).toBe(true);
    expect(isWithinDeliveryWindow(at730pm, tz)).toBe(true);
    expect(isWithinDeliveryWindow(at859pm, tz)).toBe(true);
  });

  it('blocks delivery outside 5:00 PM – 9:00 PM local time', () => {
    const at10am = parseDateTimeLocalInTz('2026-12-25T10:00', tz)!;
    const at459pm = parseDateTimeLocalInTz('2026-12-25T16:59', tz)!;
    const at9pm = parseDateTimeLocalInTz('2026-12-25T21:00', tz)!;
    const at11pm = parseDateTimeLocalInTz('2026-12-25T23:00', tz)!;
    expect(isWithinDeliveryWindow(at10am, tz)).toBe(false);
    expect(isWithinDeliveryWindow(at459pm, tz)).toBe(false);
    expect(isWithinDeliveryWindow(at9pm, tz)).toBe(false);
    expect(isWithinDeliveryWindow(at11pm, tz)).toBe(false);
  });
});
