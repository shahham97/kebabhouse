import { describe, expect, it } from 'vitest';
import { computeScaledModifierLimits } from '@/modules/catalog/banquet';

describe('computeScaledModifierLimits (Banquet per-person scaling)', () => {
  it('keeps base limits when scaleWithGuests is false', () => {
    const res = computeScaledModifierLimits({
      minSelect: 0,
      maxSelect: 3,
      required: false,
      scaleWithGuests: false,
      quantity: 6,
      baseGroupSize: 2,
    });
    expect(res).toEqual({ multiplier: 1, effectiveMin: 0, effectiveMax: 3 });
  });

  it('scales Banquet 1 (base 2: 1 Pide, 2 Dips) cleanly for 2, 3, 4, and 6 people', () => {
    // 2 people -> 1x (1 Pide, 2 Dips)
    expect(
      computeScaledModifierLimits({
        minSelect: 1,
        maxSelect: 1,
        required: true,
        scaleWithGuests: true,
        quantity: 2,
        baseGroupSize: 2,
      })
    ).toEqual({ multiplier: 1, effectiveMin: 1, effectiveMax: 1 });

    // 4 people -> 2x (2 Pides, 4 Dips)
    expect(
      computeScaledModifierLimits({
        minSelect: 2,
        maxSelect: 2,
        required: true,
        scaleWithGuests: true,
        quantity: 4,
        baseGroupSize: 2,
      })
    ).toEqual({ multiplier: 2, effectiveMin: 4, effectiveMax: 4 });

    // 6 people -> 3x (3 Pides)
    expect(
      computeScaledModifierLimits({
        minSelect: 1,
        maxSelect: 1,
        required: true,
        scaleWithGuests: true,
        quantity: 6,
        baseGroupSize: 2,
      })
    ).toEqual({ multiplier: 3, effectiveMin: 3, effectiveMax: 3 });
  });

  it('scales Banquet 2 (base 4: 2 Pides, 4 Dips) for 4 and 8 people', () => {
    expect(
      computeScaledModifierLimits({
        minSelect: 4,
        maxSelect: 4,
        required: true,
        scaleWithGuests: true,
        quantity: 4,
        baseGroupSize: 4,
      })
    ).toEqual({ multiplier: 1, effectiveMin: 4, effectiveMax: 4 });

    expect(
      computeScaledModifierLimits({
        minSelect: 4,
        maxSelect: 4,
        required: true,
        scaleWithGuests: true,
        quantity: 8,
        baseGroupSize: 4,
      })
    ).toEqual({ multiplier: 2, effectiveMin: 8, effectiveMax: 8 });
  });
});
