import { describe, expect, it } from 'vitest';
import { computeEffectiveModifierPriceCents } from '@/modules/catalog/modifier-pricing';

describe('computeEffectiveModifierPriceCents', () => {
  it('charges $0 for first 3 sauces and $0.50 for each additional sauce', () => {
    const sauceGroup = { freeSelectCount: 3, extraOptionPriceCents: 50 };
    expect(computeEffectiveModifierPriceCents(sauceGroup, 0, 0)).toBe(0);
    expect(computeEffectiveModifierPriceCents(sauceGroup, 0, 1)).toBe(0);
    expect(computeEffectiveModifierPriceCents(sauceGroup, 0, 2)).toBe(0);
    expect(computeEffectiveModifierPriceCents(sauceGroup, 0, 3)).toBe(50);
    expect(computeEffectiveModifierPriceCents(sauceGroup, 0, 4)).toBe(50);
  });

  it('preserves base option upcharges alongside tiered extra fee', () => {
    const sauceGroup = { freeSelectCount: 3, extraOptionPriceCents: 50 };
    expect(computeEffectiveModifierPriceCents(sauceGroup, 50, 0)).toBe(50);
    expect(computeEffectiveModifierPriceCents(sauceGroup, 50, 3)).toBe(100);
  });

  it('returns base option price unchanged when freeSelectCount is 0', () => {
    const extrasGroup = { freeSelectCount: 0, extraOptionPriceCents: 0 };
    expect(computeEffectiveModifierPriceCents(extrasGroup, 150, 0)).toBe(150);
    expect(computeEffectiveModifierPriceCents(extrasGroup, 350, 4)).toBe(350);
  });
});
