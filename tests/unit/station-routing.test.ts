import { describe, expect, it } from 'vitest';
import { ConflictError } from '@/lib/errors';
import { resolveStationId } from '@/modules/orders/state';
import {
  CATEGORY_STATION_MAP,
  COUNTER_SORT_ORDER,
  LUNCH_BOX_STATION_DEF,
  PRODUCT_STATION_OVERRIDES,
  resolveExpectedStationCode,
} from '@/modules/orders/station-routing';

describe('Station Routing Precedence (resolveStationId)', () => {
  it('follows strict precedence: variant -> product -> category -> store default', () => {
    expect(
      resolveStationId({
        variantStationId: 'st_var',
        productStationId: 'st_prod',
        categoryStationId: 'st_cat',
        storeDefaultStationId: 'st_store',
      })
    ).toBe('st_var');

    expect(
      resolveStationId({
        variantStationId: null,
        productStationId: 'st_prod',
        categoryStationId: 'st_cat',
        storeDefaultStationId: 'st_store',
      })
    ).toBe('st_prod');

    expect(
      resolveStationId({
        variantStationId: null,
        productStationId: null,
        categoryStationId: 'st_cat',
        storeDefaultStationId: 'st_store',
      })
    ).toBe('st_cat');

    expect(
      resolveStationId({
        variantStationId: undefined,
        productStationId: undefined,
        categoryStationId: null,
        storeDefaultStationId: 'st_store',
      })
    ).toBe('st_store');
  });

  it('throws ConflictError when no station is configured at any level', () => {
    expect(() =>
      resolveStationId({
        variantStationId: null,
        productStationId: null,
        categoryStationId: null,
        storeDefaultStationId: null,
      })
    ).toThrow(ConflictError);
  });
});

describe('Phase 1 Canonical Station Mapping Rules', () => {
  it('defines the Lunch Boxes station as a visible KDS station before Counter', () => {
    expect(LUNCH_BOX_STATION_DEF).toEqual({
      code: 'lunch-box',
      name: 'Lunch Boxes',
      color: '#0D9488',
      sortOrder: 6,
      autoComplete: false,
      active: true,
    });
    expect(COUNTER_SORT_ORDER).toBe(7);
  });

  it('routes kebab rolls to kebab (not grill) and snack packs to snack-pack', () => {
    expect(CATEGORY_STATION_MAP['kebab-rolls']).toBe('kebab');
    expect(CATEGORY_STATION_MAP['snack-packs']).toBe('snack-pack');
    expect(resolveExpectedStationCode('kebab-rolls', 'chicken-kebab-roll')).toBe('kebab');
    expect(resolveExpectedStationCode('snack-packs', 'chicken-snack-pack')).toBe('snack-pack');
  });

  it('routes pides, pizzas, gozleme, and Turkish breads to pizza (not kebab)', () => {
    expect(CATEGORY_STATION_MAP['turkish-pides']).toBe('pizza');
    expect(CATEGORY_STATION_MAP['gourmet-pizzas']).toBe('pizza');
    expect(CATEGORY_STATION_MAP['gozleme']).toBe('pizza');
    expect(CATEGORY_STATION_MAP['bread-and-kids']).toBe('pizza');
    expect(resolveExpectedStationCode('turkish-pides', 'pide-spinach-feta')).toBe('pizza');
    expect(resolveExpectedStationCode('bread-and-kids', 'bread-plain')).toBe('pizza');
  });

  it('overrides kids-chicken-nuggets inside bread-and-kids to fryer', () => {
    expect(PRODUCT_STATION_OVERRIDES['kids-chicken-nuggets']).toBe('fryer');
    expect(resolveExpectedStationCode('bread-and-kids', 'kids-chicken-nuggets')).toBe('fryer');
  });

  it('routes lunch boxes to dedicated lunch-box station', () => {
    expect(CATEGORY_STATION_MAP['lunch-boxes']).toBe('lunch-box');
    expect(resolveExpectedStationCode('lunch-boxes', 'lunch-box-chicken')).toBe('lunch-box');
  });

  it('routes homemade dips, hot entrees, and sides to fryer so dips are visible on KDS', () => {
    expect(CATEGORY_STATION_MAP['hot-entrees']).toBe('fryer');
    expect(CATEGORY_STATION_MAP['sides']).toBe('fryer');
    expect(CATEGORY_STATION_MAP['homemade-dips']).toBe('fryer');
    expect(resolveExpectedStationCode('homemade-dips', 'dip-hummus')).toBe('fryer');
  });

  it('routes mains/skewers, burgers, and banquets to grill, and beverages/desserts to counter', () => {
    expect(CATEGORY_STATION_MAP['mains-skewers']).toBe('grill');
    expect(CATEGORY_STATION_MAP['burgers']).toBe('grill');
    expect(CATEGORY_STATION_MAP['banquets']).toBe('grill');
    expect(CATEGORY_STATION_MAP['beverages']).toBe('counter');
    expect(CATEGORY_STATION_MAP['desserts']).toBe('counter');
  });
});
