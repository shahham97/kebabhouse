import 'server-only';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { hashToken } from '@/lib/auth';
import {
  partitionOrdersForTvBoard,
  partitionOrdersForTwoColumnTvBoard,
  TV_BOARD_ACTIVE_STATUSES,
  type TvBoardData,
  type TvOrderDTO,
} from './board-helpers';

const LAST_SEEN_THROTTLE_MS = 30_000;
const lastSeenWriteMap = new Map<string, number>();

export interface ValidatedTvDevice {
  id: string;
  storeId: string;
  name: string;
  store: {
    id: string;
    name: string;
    timezone: string;
  };
}

export interface TvDisplayDeviceDTO {
  id: string;
  name: string;
  active: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

/**
 * Validates a raw TV board token against Device(kind='TV_BOARD', active=true) via SHA-256 hash.
 * Optionally updates Device.lastSeenAt with a 30s per-device throttle.
 */
export async function validateTvBoardToken(
  rawToken: string,
  options?: { touchLastSeen?: boolean }
): Promise<ValidatedTvDevice | null> {
  const trimmed = rawToken.trim();
  if (!trimmed || trimmed.length > 256) return null;

  const tokenHash = hashToken(trimmed);
  const device = await db.device.findFirst({
    where: {
      tokenHash,
      kind: 'TV_BOARD',
      active: true,
    },
    select: {
      id: true,
      storeId: true,
      name: true,
      lastSeenAt: true,
      store: {
        select: {
          id: true,
          name: true,
          timezone: true,
        },
      },
    },
  });

  if (!device) return null;

  if (options?.touchLastSeen) {
    const nowMs = Date.now();
    const lastMemWrite = lastSeenWriteMap.get(device.id) ?? 0;
    const lastDbWrite = device.lastSeenAt ? device.lastSeenAt.getTime() : 0;
    if (
      nowMs - lastMemWrite >= LAST_SEEN_THROTTLE_MS &&
      nowMs - lastDbWrite >= LAST_SEEN_THROTTLE_MS
    ) {
      lastSeenWriteMap.set(device.id, nowMs);
      db.device
        .update({
          where: { id: device.id },
          data: { lastSeenAt: new Date(nowMs) },
        })
        .catch(() => {
          // Non-critical heartbeat update
        });
    }
  }

  return {
    id: device.id,
    storeId: device.storeId,
    name: device.name,
    store: device.store,
  };
}

/**
 * Fetches all active orders for the 4-column TV board and returns a deterministic hash + payload.
 */
export async function getTvBoardSnapshot(
  storeId: string,
  deviceName: string
): Promise<{ hash: string; data: TvBoardData }> {
  const [store, orders] = await Promise.all([
    db.store.findUniqueOrThrow({
      where: { id: storeId },
      select: { id: true, name: true, timezone: true },
    }),
    db.order.findMany({
      where: {
        storeId,
        status: { in: [...TV_BOARD_ACTIVE_STATUSES] },
      },
      orderBy: [{ createdAt: 'asc' }],
      select: {
        id: true,
        number: true,
        channel: true,
        fulfilment: true,
        timing: true,
        scheduledFor: true,
        tableNumber: true,
        customerName: true,
        status: true,
        externalProvider: true,
        externalDisplayId: true,
        createdAt: true,
        sentToKitchenAt: true,
        readyAt: true,
        items: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            productName: true,
            variantName: true,
            quantity: true,
          },
        },
        tickets: {
          orderBy: { station: { sortOrder: 'asc' } },
          select: {
            id: true,
            status: true,
            station: {
              select: {
                name: true,
                code: true,
                color: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const dtos: TvOrderDTO[] = orders.map((o) => ({
    id: o.id,
    number: o.number,
    channel: o.channel,
    fulfilment: o.fulfilment,
    timing: o.timing,
    scheduledFor: o.scheduledFor ? o.scheduledFor.toISOString() : null,
    tableNumber: o.tableNumber,
    customerName: o.customerName,
    status: o.status,
    externalProvider: o.externalProvider,
    externalDisplayId: o.externalDisplayId,
    createdAt: o.createdAt.toISOString(),
    sentToKitchenAt: o.sentToKitchenAt ? o.sentToKitchenAt.toISOString() : null,
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    items: o.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      variantName: item.variantName,
      quantity: item.quantity,
    })),
    tickets: o.tickets.map((t) => ({
      id: t.id,
      stationName: t.station.name,
      stationCode: t.station.code,
      stationColor: t.station.color,
      status: t.status,
    })),
  }));

  const columns = partitionOrdersForTvBoard(dtos);
  const stages = partitionOrdersForTwoColumnTvBoard(dtos);
  const counts = {
    DINE_IN: columns.DINE_IN.length,
    ONLINE: columns.ONLINE.length,
    PICKUP: columns.PICKUP.length,
    EXTERNAL: columns.EXTERNAL.length,
    total: dtos.length,
  };
  const stageCounts = {
    IN_KITCHEN: stages.IN_KITCHEN.length,
    READY: stages.READY.length,
    total: dtos.length,
  };

  const hash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        storeId: store.id,
        storeName: store.name,
        deviceName,
        stages,
      })
    )
    .digest('hex')
    .slice(0, 16);

  const data: TvBoardData = {
    store,
    deviceName,
    generatedAt: new Date().toISOString(),
    columns,
    counts,
    stages,
    stageCounts,
  };

  return { hash, data };
}

export async function getTvDisplayDevices(
  storeId: string
): Promise<TvDisplayDeviceDTO[]> {
  const rows = await db.device.findMany({
    where: { storeId, kind: 'TV_BOARD' },
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      name: true,
      active: true,
      lastSeenAt: true,
      createdAt: true,
    },
  });

  return rows.map((d) => ({
    id: d.id,
    name: d.name,
    active: d.active,
    lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
    createdAt: d.createdAt.toISOString(),
  }));
}
