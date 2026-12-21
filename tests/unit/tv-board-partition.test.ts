import { describe, expect, it } from 'vitest';
import {
  classifyOrderColumn,
  getExternalPlatformBrand,
  partitionOrdersForTvBoard,
  truncateOrderItems,
  type TvOrderDTO,
  type TvOrderItemDTO,
} from '@/modules/tv/board-helpers';

function makeOrder(overrides: Partial<TvOrderDTO> = {}): TvOrderDTO {
  return {
    id: overrides.id ?? 'ord_1',
    number: overrides.number ?? '#SK-0001',
    channel: overrides.channel ?? 'TILL',
    fulfilment: overrides.fulfilment ?? 'DINE_IN',
    tableNumber: overrides.tableNumber ?? null,
    customerName: overrides.customerName ?? 'Walk-in',
    status: overrides.status ?? 'IN_KITCHEN',
    externalProvider: overrides.externalProvider ?? null,
    externalDisplayId: overrides.externalDisplayId ?? null,
    createdAt: overrides.createdAt ?? new Date().toISOString(),
    sentToKitchenAt: overrides.sentToKitchenAt ?? new Date().toISOString(),
    readyAt: overrides.readyAt ?? null,
    items: overrides.items ?? [],
    tickets: overrides.tickets ?? [],
  };
}

function makeItems(count: number): TvOrderItemDTO[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `item_${idx + 1}`,
    productName: `Kebab Item ${idx + 1}`,
    variantName: 'Regular',
    quantity: idx + 1,
  }));
}

describe('TV Board 4-column mutually exclusive partitioning', () => {
  it('routes DINE-IN, ONLINE, PICKUP, and UBER EATS / DOORDASH into mutually exclusive columns', () => {
    const orders: TvOrderDTO[] = [
      makeOrder({ id: 'o_dine', channel: 'TILL', fulfilment: 'DINE_IN', tableNumber: '7' }),
      makeOrder({ id: 'o_online', channel: 'WEB', fulfilment: 'DELIVERY' }),
      makeOrder({ id: 'o_pickup_web', channel: 'WEB', fulfilment: 'PICKUP' }),
      makeOrder({ id: 'o_pickup_till', channel: 'TILL', fulfilment: 'PICKUP' }),
      makeOrder({
        id: 'o_uber_provider',
        channel: 'WEB',
        fulfilment: 'DELIVERY',
        externalProvider: 'UBER_EATS',
        externalDisplayId: 'A4F2B',
      }),
      makeOrder({
        id: 'o_uber_channel',
        channel: 'UBER_EATS',
        fulfilment: 'PICKUP',
        externalProvider: null,
      }),
      makeOrder({
        id: 'o_doordash',
        channel: 'DOORDASH',
        fulfilment: 'DELIVERY',
        externalProvider: 'DOORDASH',
        externalDisplayId: 'DD-902',
      }),
      makeOrder({
        id: 'o_phone_delivery',
        channel: 'PHONE',
        fulfilment: 'DELIVERY',
      }),
    ];

    const cols = partitionOrdersForTvBoard(orders);

    expect(cols.DINE_IN.map((o) => o.id)).toEqual(['o_dine']);
    expect(cols.ONLINE.map((o) => o.id)).toEqual(['o_online', 'o_phone_delivery']);
    expect(cols.PICKUP.map((o) => o.id)).toEqual(['o_pickup_web', 'o_pickup_till']);
    expect(cols.EXTERNAL.map((o) => o.id)).toEqual([
      'o_uber_provider',
      'o_uber_channel',
      'o_doordash',
    ]);

    // Mutually exclusive invariant: every order appears in exactly one column
    const allIds = [
      ...cols.DINE_IN,
      ...cols.ONLINE,
      ...cols.PICKUP,
      ...cols.EXTERNAL,
    ].map((o) => o.id);
    expect(allIds).toHaveLength(orders.length);
    expect(new Set(allIds).size).toBe(orders.length);
  });

  it('never leaks an external Uber Eats or DoorDash order into DINE_IN or PICKUP', () => {
    expect(
      classifyOrderColumn({
        channel: 'UBER_EATS',
        fulfilment: 'PICKUP',
        externalProvider: 'UBER_EATS',
      })
    ).toBe('EXTERNAL');

    expect(
      classifyOrderColumn({
        channel: 'TILL',
        fulfilment: 'DINE_IN',
        externalProvider: 'DOORDASH',
      })
    ).toBe('EXTERNAL');
  });

  it('detects external platform brand accurately', () => {
    expect(
      getExternalPlatformBrand({ channel: 'WEB', externalProvider: 'UBER_EATS' })
    ).toBe('UBER_EATS');
    expect(
      getExternalPlatformBrand({ channel: 'DOORDASH', externalProvider: null })
    ).toBe('DOORDASH');
  });
});

describe('TV Board item truncation helper', () => {
  it('does not truncate orders with 3 or fewer items', () => {
    for (const n of [0, 1, 2, 3]) {
      const res = truncateOrderItems(makeItems(n));
      expect(res.visible).toHaveLength(n);
      expect(res.overflowCount).toBe(0);
      expect(res.overflowLabel).toBeNull();
    }
  });

  it('truncates 4 items with singular ellipsis label', () => {
    const res = truncateOrderItems(makeItems(4));
    expect(res.visible).toHaveLength(3);
    expect(res.overflowCount).toBe(1);
    expect(res.overflowLabel).toBe('… +1 more item');
  });

  it('truncates 6 and 15 items with crisp plural continuation ellipsis', () => {
    const six = truncateOrderItems(makeItems(6));
    expect(six.visible).toHaveLength(3);
    expect(six.overflowCount).toBe(3);
    expect(six.overflowLabel).toBe('… +3 more items');

    const fifteen = truncateOrderItems(makeItems(15));
    expect(fifteen.visible).toHaveLength(3);
    expect(fifteen.overflowCount).toBe(12);
    expect(fifteen.overflowLabel).toBe('… +12 more items');
  });
});
