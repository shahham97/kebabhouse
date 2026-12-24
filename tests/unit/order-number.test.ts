import { describe, expect, it } from 'vitest';
import { formatOrderNumberFromDateKey } from '@/modules/orders/order-number';

describe('6-digit unique order number formula', () => {
  it('encodes year digit + 3-digit day-of-year + 2-digit sequence starting from 1', () => {
    // 2026-01-01 -> year=6, dayOfYear=001, seq=01 -> 600101
    expect(formatOrderNumberFromDateKey('20260101', 1)).toBe('600101');
    expect(formatOrderNumberFromDateKey('20260101', 9)).toBe('600109');
    expect(formatOrderNumberFromDateKey('20260101', 42)).toBe('600142');
    // 2026-12-24 -> year=6, dayOfYear=358, seq=01 -> 635801
    expect(formatOrderNumberFromDateKey('20261224', 1)).toBe('635801');
    expect(formatOrderNumberFromDateKey('20261224', 2)).toBe('635802');
    expect(formatOrderNumberFromDateKey('20261224', 99)).toBe('635899');
  });

  it('produces unique numbers across every day of a leap year and non-leap year', () => {
    const seen = new Set<string>();
    for (const year of [2026, 2027, 2028]) {
      const start = Date.UTC(year, 0, 1);
      const end = Date.UTC(year + 1, 0, 1);
      for (let t = start; t < end; t += 86_400_000) {
        const d = new Date(t);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        const dateKey = `${y}${m}${day}`;
        for (const seq of [1, 2, 10, 99]) {
          const num = formatOrderNumberFromDateKey(dateKey, seq);
          expect(num).toMatch(/^\d{6}$/);
          expect(seen.has(num)).toBe(false);
          seen.add(num);
        }
      }
    }
  });

  it('gracefully extends without collision if a day exceeds 99 orders', () => {
    expect(formatOrderNumberFromDateKey('20261224', 100)).toBe('6358100');
  });

  it('rejects malformed dateKey', () => {
    expect(() => formatOrderNumberFromDateKey('2026-12-24', 1)).toThrow();
  });
});
