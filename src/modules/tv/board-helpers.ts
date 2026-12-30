export type TvColumnKey = 'DINE_IN' | 'ONLINE' | 'PICKUP' | 'EXTERNAL';
export type TvStageKey = 'IN_KITCHEN' | 'READY';

export interface TvOrderItemDTO {
  id: string;
  productName: string;
  variantName: string;
  quantity: number;
}

export interface TvStationProgressDTO {
  id: string;
  stationName: string;
  stationCode: string;
  stationColor: string;
  status: string; // NEW | PREPARING | READY
}

export interface TvOrderDTO {
  id: string;
  number: string;
  channel: string;
  fulfilment: string;
  timing?: string; // ASAP | SCHEDULED
  scheduledFor?: string | null;
  tableNumber: string | null;
  customerName: string;
  status: string; // PLACED | IN_KITCHEN | PREPARING | READY
  externalProvider: string | null;
  externalDisplayId: string | null;
  createdAt: string;
  sentToKitchenAt: string | null;
  readyAt: string | null;
  items: TvOrderItemDTO[];
  tickets: TvStationProgressDTO[];
}

export interface TvBoardData {
  store: {
    id: string;
    name: string;
    timezone: string;
  };
  deviceName: string;
  generatedAt: string;
  columns: Record<TvColumnKey, TvOrderDTO[]>;
  counts: Record<TvColumnKey, number> & { total: number };
  stages: Record<TvStageKey, TvOrderDTO[]>;
  stageCounts: Record<TvStageKey, number> & { total: number };
}

export interface TruncatedOrderItemsResult {
  visible: TvOrderItemDTO[];
  overflowCount: number;
  overflowLabel: string | null;
}

export const TV_BOARD_ACTIVE_STATUSES = [
  'PLACED',
  'IN_KITCHEN',
  'PREPARING',
  'READY',
] as const;

export const TV_CARD_MAX_VISIBLE_ITEMS = 3;

/**
 * Classifies an active order into exactly one of the 4 mutually exclusive TV columns:
 * 1. EXTERNAL (Uber Eats & DoorDash) — checked first so external pickup/delivery never leaks into other columns
 * 2. DINE_IN — non-external dine-in orders
 * 3. PICKUP — non-external pickup orders
 * 4. ONLINE — web delivery and any remaining non-pickup/non-dine-in orders
 */
export function classifyOrderColumn(
  order: Pick<TvOrderDTO, 'channel' | 'fulfilment' | 'externalProvider'>
): TvColumnKey {
  const channel = (order.channel || '').toUpperCase();
  const fulfilment = (order.fulfilment || '').toUpperCase();
  const externalProvider = order.externalProvider?.trim().toUpperCase() || null;

  if (
    externalProvider !== null ||
    channel === 'UBER_EATS' ||
    channel === 'DOORDASH'
  ) {
    return 'EXTERNAL';
  }

  if (fulfilment === 'DINE_IN') {
    return 'DINE_IN';
  }

  if (fulfilment === 'PICKUP') {
    return 'PICKUP';
  }

  return 'ONLINE';
}

export function classifyOrderStage(status: string): TvStageKey {
  return (status || '').toUpperCase() === 'READY' ? 'READY' : 'IN_KITCHEN';
}

export function partitionOrdersForTwoColumnTvBoard(
  orders: TvOrderDTO[]
): Record<TvStageKey, TvOrderDTO[]> {
  const stages: Record<TvStageKey, TvOrderDTO[]> = {
    IN_KITCHEN: [],
    READY: [],
  };

  for (const order of orders) {
    stages[classifyOrderStage(order.status)].push(order);
  }

  return stages;
}

export function partitionOrdersForTvBoard(
  orders: TvOrderDTO[]
): Record<TvColumnKey, TvOrderDTO[]> {
  const columns: Record<TvColumnKey, TvOrderDTO[]> = {
    DINE_IN: [],
    ONLINE: [],
    PICKUP: [],
    EXTERNAL: [],
  };

  for (const order of orders) {
    const col = classifyOrderColumn(order);
    columns[col].push(order);
  }

  return columns;
}

export function truncateOrderItems(
  items: TvOrderItemDTO[],
  maxVisible = TV_CARD_MAX_VISIBLE_ITEMS
): TruncatedOrderItemsResult {
  const limit = Math.max(0, maxVisible);
  const visible = items.slice(0, limit);
  const overflowCount = Math.max(0, items.length - limit);
  const overflowLabel =
    overflowCount > 0
      ? `… +${overflowCount} more ${overflowCount === 1 ? 'item' : 'items'}`
      : null;

  return { visible, overflowCount, overflowLabel };
}

export function getExternalPlatformBrand(
  order: Pick<TvOrderDTO, 'channel' | 'externalProvider'>
): 'UBER_EATS' | 'DOORDASH' | 'EXTERNAL' {
  const provider = (order.externalProvider || order.channel || '').toUpperCase();
  if (provider === 'UBER_EATS') return 'UBER_EATS';
  if (provider === 'DOORDASH') return 'DOORDASH';
  return 'EXTERNAL';
}
