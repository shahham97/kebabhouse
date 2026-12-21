import { describe, expect, it } from 'vitest';
import {
  computeScaledModifierLimits,
  MAX_BANQUET_GUESTS,
  sanitizeGuestCountInput,
} from '@/modules/catalog/banquet';
import { expandOrderItemForKitchen } from '@/modules/kitchen/banquet-split';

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

describe('sanitizeGuestCountInput (Safe arbitrary banquet guest input)', () => {
  it('strips SQL-injection payloads and non-digits safely', () => {
    expect(sanitizeGuestCountInput('4; DROP TABLE Order;--', 4)).toBe(4);
    expect(sanitizeGuestCountInput("8' OR '1'='1", 4)).toBe(811 > MAX_BANQUET_GUESTS ? MAX_BANQUET_GUESTS : 811);
    expect(sanitizeGuestCountInput('abc!@#', 4)).toBe(4);
    expect(sanitizeGuestCountInput('', 2)).toBe(2);
    expect(sanitizeGuestCountInput('  12 guests ', 4)).toBe(12);
  });

  it('clamps values below minGuests and above MAX_BANQUET_GUESTS (200)', () => {
    expect(sanitizeGuestCountInput('1', 4)).toBe(4);
    expect(sanitizeGuestCountInput('-5', 4)).toBe(5);
    expect(sanitizeGuestCountInput('0', 2)).toBe(2);
    expect(sanitizeGuestCountInput('250', 4)).toBe(MAX_BANQUET_GUESTS);
    expect(sanitizeGuestCountInput('999999', 2)).toBe(MAX_BANQUET_GUESTS);
    expect(sanitizeGuestCountInput('15', 4)).toBe(15);
  });
});

describe('expandOrderItemForKitchen (Multi-station KDS splitting)', () => {
  it('returns null for standard single-station items (no components, no cross-station modifiers)', () => {
    const res = expandOrderItemForKitchen({
      orderItemId: 'oi_1',
      productName: 'Chicken Kebab Roll',
      variantName: 'Regular',
      primaryStationId: 'st_kebab',
      quantity: 2,
      baseGroupSize: 1,
      notes: 'No onion',
      kitchenComponents: [],
      modifiers: [
        { optionId: 'm1', optionName: 'Garlic Sauce', groupName: 'Sauces', stationId: null },
        { optionId: 'm2', optionName: 'Lettuce', groupName: 'Salads', stationId: 'st_kebab' },
      ],
    });
    expect(res).toBeNull();
  });

  it('splits Banquet 2 for 8 guests across Grill, Pizza & Pide Oven, and Fryer with 2x scaling', () => {
    const lines = expandOrderItemForKitchen({
      orderItemId: 'oi_banquet2',
      productName: 'Banquet 2 (For 4 People)',
      variantName: 'Per Person',
      primaryStationId: 'st_grill',
      quantity: 8,
      baseGroupSize: 4,
      notes: 'Allergies: none',
      kitchenComponents: [
        { stationId: 'st_grill', label: 'Chicken Skewers', quantityPerBase: 4, scaleWithGuests: true, sortOrder: 0 },
        { stationId: 'st_grill', label: 'Lamb Skewers', quantityPerBase: 4, scaleWithGuests: true, sortOrder: 1 },
        { stationId: 'st_grill', label: 'Turkish Rice & Veg', quantityPerBase: 1, scaleWithGuests: true, sortOrder: 2 },
        { stationId: 'st_pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: true, sortOrder: 3 },
        { stationId: 'st_fryer', label: 'Parma Chicken', quantityPerBase: 4, scaleWithGuests: true, sortOrder: 4 },
        { stationId: 'st_fryer', label: 'Feta Rolls', quantityPerBase: 4, scaleWithGuests: true, sortOrder: 5 },
      ],
      modifiers: [
        { optionId: 'p1', optionName: 'Spinach & Feta Pide', groupName: 'Choice of Large Turkish Pides (Pick 2)', stationId: 'st_pizza' },
        { optionId: 'p1', optionName: 'Spinach & Feta Pide', groupName: 'Choice of Large Turkish Pides (Pick 2)', stationId: 'st_pizza' },
        { optionId: 'p2', optionName: 'Meat Lovers Pide', groupName: 'Choice of Large Turkish Pides (Pick 2)', stationId: 'st_pizza' },
        { optionId: 'p2', optionName: 'Meat Lovers Pide', groupName: 'Choice of Large Turkish Pides (Pick 2)', stationId: 'st_pizza' },
        { optionId: 'd1', optionName: 'Hummus Dip', groupName: 'Choice of Dips (Pick 4)', stationId: 'st_fryer' },
        { optionId: 'd1', optionName: 'Hummus Dip', groupName: 'Choice of Dips (Pick 4)', stationId: 'st_fryer' },
        { optionId: 'd2', optionName: 'Garlic Dip', groupName: 'Choice of Dips (Pick 4)', stationId: 'st_fryer' },
      ],
    });

    expect(lines).not.toBeNull();
    const grillLines = lines!.filter((l) => l.stationId === 'st_grill');
    const pizzaLines = lines!.filter((l) => l.stationId === 'st_pizza');
    const fryerLines = lines!.filter((l) => l.stationId === 'st_fryer');

    // Grill: 8x Chicken Skewers, 8x Lamb Skewers, 2x Turkish Rice & Veg (all implicit)
    expect(grillLines.map((l) => ({ label: l.label, qty: l.quantity, implicit: l.isImplicit }))).toEqual([
      { label: 'Chicken Skewers', qty: 8, implicit: true },
      { label: 'Lamb Skewers', qty: 8, implicit: true },
      { label: 'Turkish Rice & Veg', qty: 2, implicit: true },
    ]);

    // Pizza: 2x Plain Turkish Bread (implicit) + 2x Spinach & Feta Pide + 2x Meat Lovers Pide
    expect(pizzaLines.map((l) => ({ label: l.label, qty: l.quantity, implicit: l.isImplicit }))).toEqual([
      { label: 'Plain Turkish Bread', qty: 2, implicit: true },
      { label: 'Spinach & Feta Pide', qty: 2, implicit: false },
      { label: 'Meat Lovers Pide', qty: 2, implicit: false },
    ]);

    // Fryer: 8x Parma Chicken, 8x Feta Rolls (implicit) + 2x Hummus Dip + 1x Garlic Dip
    expect(fryerLines.map((l) => ({ label: l.label, qty: l.quantity, implicit: l.isImplicit }))).toEqual([
      { label: 'Parma Chicken', qty: 8, implicit: true },
      { label: 'Feta Rolls', qty: 8, implicit: true },
      { label: 'Hummus Dip', qty: 2, implicit: false },
      { label: 'Garlic Dip', qty: 1, implicit: false },
    ]);

    expect(lines!.every((l) => l.parentLabel === 'Banquet 2 (For 4 People)')).toBe(true);
    expect(lines!.every((l) => l.notes === 'Allergies: none')).toBe(true);
  });

  it('does not scale components with scaleWithGuests=false', () => {
    const lines = expandOrderItemForKitchen({
      orderItemId: 'oi_fixed',
      productName: 'Banquet Custom',
      variantName: 'Per Person',
      primaryStationId: 'st_grill',
      quantity: 8,
      baseGroupSize: 2,
      notes: '',
      kitchenComponents: [
        { stationId: 'st_pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: false, sortOrder: 0 },
      ],
      modifiers: [],
    });

    expect(lines).toHaveLength(1);
    expect(lines![0]!.quantity).toBe(1);
    expect(lines![0]!.isImplicit).toBe(true);
  });
});
