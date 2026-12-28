import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TZ,
  formatDateTimeLocalInTz,
  getStoreDateKey,
  getStoreStartOfDay,
  msUntilStoreHour,
  parseScheduledDateTimeInput,
} from '@/lib/time';

describe('Canberra / Gungahlin timezone standardization', () => {
  it('defaults to Australia/Canberra (matching Gungahlin & ACT 2911-2914)', () => {
    if (!process.env.STORE_TIMEZONE) {
      expect(DEFAULT_TZ).toBe('Australia/Canberra');
    } else {
      expect(['Australia/Canberra', 'Australia/Sydney']).toContain(DEFAULT_TZ);
    }
  });

  it('parses bare datetime-local values as Canberra AEDT (summer UTC+11) and AEST (winter UTC+10)', () => {
    // Dec 25 is AEDT (UTC+11): 18:30 local = 07:30 UTC
    const summer = parseScheduledDateTimeInput('2026-12-25T18:30', 'Australia/Canberra');
    expect(summer?.toISOString()).toBe('2026-12-25T07:30:00.000Z');
    expect(formatDateTimeLocalInTz(summer!, 'Australia/Canberra')).toBe('2026-12-25T18:30');

    // Jul 15 is AEST (UTC+10): 18:30 local = 08:30 UTC
    const winter = parseScheduledDateTimeInput('2026-07-15T18:30', 'Australia/Canberra');
    expect(winter?.toISOString()).toBe('2026-07-15T08:30:00.000Z');
    expect(formatDateTimeLocalInTz(winter!, 'Australia/Canberra')).toBe('2026-07-15T18:30');
  });

  it('preserves explicit ISO UTC timestamps passed to parseScheduledDateTimeInput', () => {
    const parsed = parseScheduledDateTimeInput('2026-12-29T07:30:00.000Z', 'Australia/Canberra');
    expect(parsed?.toISOString()).toBe('2026-12-29T07:30:00.000Z');
    expect(parseScheduledDateTimeInput('', 'Australia/Canberra')).toBeNull();
    expect(parseScheduledDateTimeInput('invalid', 'Australia/Canberra')).toBeNull();
  });

  it('computes start of day as Canberra midnight instead of UTC midnight', () => {
    // 2026-12-28T16:30:00Z is already 2026-12-29 03:30 AEDT in Canberra
    const now = new Date('2026-12-28T16:30:00.000Z');
    expect(getStoreDateKey(now, 'Australia/Canberra')).toBe('20261229');

    const startOfDay = getStoreStartOfDay(now, 'Australia/Canberra');
    // 2026-12-29 00:00 AEDT = 2026-12-28T13:00:00.000Z
    expect(startOfDay.toISOString()).toBe('2026-12-28T13:00:00.000Z');
  });

  it('computes msUntilStoreHour for 4:00 AM Canberra time accurately', () => {
    // At 03:30 AEDT -> 30 minutes until 04:00 AEDT
    const before4am = new Date('2026-12-28T16:30:00.000Z');
    expect(msUntilStoreHour(4, 0, 'Australia/Canberra', before4am)).toBe(30 * 60 * 1000);

    // At 05:00 AEDT -> 23 hours until next day 04:00 AEDT
    const after4am = new Date('2026-12-28T18:00:00.000Z');
    expect(msUntilStoreHour(4, 0, 'Australia/Canberra', after4am)).toBe(23 * 60 * 60 * 1000);
  });
});
