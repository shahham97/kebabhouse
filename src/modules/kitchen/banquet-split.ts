import { Prisma } from '@prisma/client';
import type { Tx } from '@/lib/db';

export interface KitchenComponentInput {
  stationId: string;
  label: string;
  quantityPerBase: number;
  scaleWithGuests: boolean;
  sortOrder: number;
}

export interface SelectedModifierRoutingInput {
  optionId: string;
  optionName: string;
  groupName: string;
  stationId: string | null;
}

export interface ExpandOrderItemInput {
  orderItemId: string;
  productName: string;
  variantName: string;
  primaryStationId: string;
  quantity: number;
  baseGroupSize: number;
  notes: string;
  kitchenComponents: KitchenComponentInput[];
  modifiers: SelectedModifierRoutingInput[];
}

export interface ExpandedKitchenLine {
  stationId: string;
  orderItemId: string;
  label: string;
  parentLabel: string;
  quantity: number;
  modifiersJson: Array<{ groupName: string; optionName: string }> | null;
  notes: string;
  isImplicit: boolean;
  sortOrder: number;
}

/**
 * Pure helper that determines whether an OrderItem should be split across multiple
 * kitchen stations (via ProductKitchenComponent rows and/or cross-station ModifierGroups).
 *
 * Returns `null` for standard single-station items (preserving 100% existing KDS behavior).
 * Returns the list of `ExpandedKitchenLine` rows for composite items (e.g. Banquets).
 */
export function expandOrderItemForKitchen(
  input: ExpandOrderItemInput
): ExpandedKitchenLine[] | null {
  const hasComponents = input.kitchenComponents.length > 0;
  const hasCrossStationModifier = input.modifiers.some(
    (m) => Boolean(m.stationId) && m.stationId !== input.primaryStationId
  );

  if (!hasComponents && !hasCrossStationModifier) {
    return null;
  }

  const safeQty = Math.max(1, Math.floor(input.quantity || 1));
  const safeBase = Math.max(1, Math.floor(input.baseGroupSize || 1));
  const multiplier = Math.max(1, Math.floor(safeQty / safeBase));

  const lines: ExpandedKitchenLine[] = [];
  let sortCounter = 0;

  if (hasComponents) {
    // 1. Implicit included components (scaled by multiplier when scaleWithGuests=true)
    const sortedComponents = [...input.kitchenComponents].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    for (const comp of sortedComponents) {
      const scaledQty =
        Math.max(1, Math.floor(comp.quantityPerBase || 1)) *
        (comp.scaleWithGuests ? multiplier : 1);
      lines.push({
        stationId: comp.stationId,
        orderItemId: input.orderItemId,
        label: comp.label,
        parentLabel: input.productName,
        quantity: scaledQty,
        modifiersJson: null,
        notes: input.notes,
        isImplicit: true,
        sortOrder: sortCounter++,
      });
    }

    // 2. Customer-chosen modifiers grouped by (targetStationId, optionName)
    const modGroups = new Map<
      string,
      { stationId: string; label: string; quantity: number }
    >();
    for (const mod of input.modifiers) {
      const targetStationId = mod.stationId || input.primaryStationId;
      const key = `${targetStationId}::${mod.optionName.toLowerCase()}`;
      const existing = modGroups.get(key);
      if (existing) {
        existing.quantity += 1;
      } else {
        modGroups.set(key, {
          stationId: targetStationId,
          label: mod.optionName,
          quantity: 1,
        });
      }
    }

    for (const entry of modGroups.values()) {
      lines.push({
        stationId: entry.stationId,
        orderItemId: input.orderItemId,
        label: entry.label,
        parentLabel: input.productName,
        quantity: entry.quantity,
        modifiersJson: null,
        notes: input.notes,
        isImplicit: false,
        sortOrder: sortCounter++,
      });
    }
  } else {
    // No kitchenComponents, but has cross-station modifier(s):
    // Keep main item on primaryStationId with its same-station modifiers,
    // and split cross-station modifiers onto their assigned stations.
    const sameStationMods = input.modifiers
      .filter((m) => !m.stationId || m.stationId === input.primaryStationId)
      .map((m) => ({ groupName: m.groupName, optionName: m.optionName }));

    lines.push({
      stationId: input.primaryStationId,
      orderItemId: input.orderItemId,
      label: input.productName,
      parentLabel: input.productName,
      quantity: safeQty,
      modifiersJson: sameStationMods.length > 0 ? sameStationMods : null,
      notes: input.notes,
      isImplicit: false,
      sortOrder: sortCounter++,
    });

    const crossMods = new Map<
      string,
      { stationId: string; label: string; quantity: number }
    >();
    for (const mod of input.modifiers) {
      if (!mod.stationId || mod.stationId === input.primaryStationId) continue;
      const key = `${mod.stationId}::${mod.optionName.toLowerCase()}`;
      const existing = crossMods.get(key);
      if (existing) {
        existing.quantity += safeQty;
      } else {
        crossMods.set(key, {
          stationId: mod.stationId,
          label: mod.optionName,
          quantity: safeQty,
        });
      }
    }

    for (const entry of crossMods.values()) {
      lines.push({
        stationId: entry.stationId,
        orderItemId: input.orderItemId,
        label: entry.label,
        parentLabel: input.productName,
        quantity: entry.quantity,
        modifiersJson: null,
        notes: input.notes,
        isImplicit: false,
        sortOrder: sortCounter++,
      });
    }
  }

  return lines;
}

interface StoredModifierJson {
  optionId?: string;
  optionName?: string;
  groupName?: string;
}

function parseStoredModifiers(raw: unknown): StoredModifierJson[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((m): m is StoredModifierJson => !!m && typeof m === 'object');
}

/**
 * Creates StationTicket rows (and StationTicketLine rows for composite/multi-station items)
 * for all OrderItems in `(orderId, round)`.
 * Standard single-station items keep 100% identical behavior (no StationTicketLine rows).
 */
export async function createExpandedRoundTickets(
  tx: Tx,
  orderId: string,
  round: number,
  releaseAt: Date
): Promise<void> {
  const items = await tx.orderItem.findMany({ where: { orderId, round } });
  if (items.length === 0) return;

  const productIds = [
    ...new Set(items.map((i) => i.productId).filter((id): id is string => Boolean(id))),
  ];
  const allOptionIds = [
    ...new Set(
      items.flatMap((i) =>
        parseStoredModifiers(i.modifiersJson)
          .map((m) => m.optionId)
          .filter((id): id is string => Boolean(id))
      )
    ),
  ];

  const [products, modifierOptions] = await Promise.all([
    productIds.length > 0
      ? tx.product.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            baseGroupSize: true,
            kitchenComponents: {
              orderBy: { sortOrder: 'asc' },
              select: {
                stationId: true,
                label: true,
                quantityPerBase: true,
                scaleWithGuests: true,
                sortOrder: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    allOptionIds.length > 0
      ? tx.modifierOption.findMany({
          where: { id: { in: allOptionIds } },
          select: {
            id: true,
            name: true,
            group: {
              select: {
                name: true,
                stationId: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const optionMap = new Map(modifierOptions.map((o) => [o.id, o]));

  const standardItemIdsByStation = new Map<string, string[]>();
  const compositeItemIdsByPrimaryStation = new Map<string, string[]>();
  const expandedLinesByStation = new Map<string, ExpandedKitchenLine[]>();
  const involvedStationIds = new Set<string>();

  for (const item of items) {
    const prod = item.productId ? productMap.get(item.productId) : undefined;
    const rawMods = parseStoredModifiers(item.modifiersJson);
    const routedMods: SelectedModifierRoutingInput[] = rawMods.map((m) => {
      const opt = m.optionId ? optionMap.get(m.optionId) : undefined;
      return {
        optionId: m.optionId ?? '',
        optionName: m.optionName ?? opt?.name ?? '',
        groupName: m.groupName ?? opt?.group.name ?? '',
        stationId: opt?.group.stationId ?? null,
      };
    });

    const expanded = expandOrderItemForKitchen({
      orderItemId: item.id,
      productName: item.productName,
      variantName: item.variantName,
      primaryStationId: item.stationId,
      quantity: item.quantity,
      baseGroupSize: prod?.baseGroupSize ?? 1,
      notes: item.notes,
      kitchenComponents: prod?.kitchenComponents ?? [],
      modifiers: routedMods,
    });

    if (!expanded) {
      // Standard single-station item: exact existing behavior
      involvedStationIds.add(item.stationId);
      const list = standardItemIdsByStation.get(item.stationId) ?? [];
      list.push(item.id);
      standardItemIdsByStation.set(item.stationId, list);
      continue;
    }

    // Composite / multi-station item
    for (const line of expanded) {
      involvedStationIds.add(line.stationId);
      const list = expandedLinesByStation.get(line.stationId) ?? [];
      list.push(line);
      expandedLinesByStation.set(line.stationId, list);
    }

    // Attach OrderItem.ticketId to its primary station if that station has lines,
    // otherwise to the first station that has lines (avoids phantom empty tickets).
    const hasPrimaryLines = expanded.some((l) => l.stationId === item.stationId);
    const attachStationId = hasPrimaryLines
      ? item.stationId
      : expanded[0]?.stationId ?? item.stationId;
    involvedStationIds.add(attachStationId);
    const compList = compositeItemIdsByPrimaryStation.get(attachStationId) ?? [];
    compList.push(item.id);
    compositeItemIdsByPrimaryStation.set(attachStationId, compList);
  }

  const stationIds = [...involvedStationIds];
  const stations = await tx.station.findMany({ where: { id: { in: stationIds } } });
  const stationMap = new Map(stations.map((s) => [s.id, s]));

  for (const stationId of stationIds) {
    const st = stationMap.get(stationId);
    const autoReady = !!st?.autoComplete;
    const ticket = await tx.stationTicket.upsert({
      where: { orderId_stationId_round: { orderId, stationId, round } },
      update: {},
      create: {
        orderId,
        stationId,
        round,
        status: autoReady ? 'READY' : 'NEW',
        releaseAt,
        readyAt: autoReady ? new Date() : null,
      },
    });

    const itemIdsToAttach = [
      ...(standardItemIdsByStation.get(stationId) ?? []),
      ...(compositeItemIdsByPrimaryStation.get(stationId) ?? []),
    ];
    if (itemIdsToAttach.length > 0) {
      await tx.orderItem.updateMany({
        where: { id: { in: itemIdsToAttach } },
        data: { ticketId: ticket.id },
      });
    }

    const linesForStation = expandedLinesByStation.get(stationId) ?? [];
    if (linesForStation.length > 0) {
      // Idempotency guard: avoid duplicating StationTicketLine rows if re-invoked
      const existingLineCount = await tx.stationTicketLine.count({
        where: { ticketId: ticket.id },
      });
      if (existingLineCount === 0) {
        await tx.stationTicketLine.createMany({
          data: linesForStation.map((line) => ({
            ticketId: ticket.id,
            orderItemId: line.orderItemId,
            label: line.label,
            parentLabel: line.parentLabel,
            quantity: line.quantity,
            modifiersJson: line.modifiersJson
              ? (line.modifiersJson as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            notes: line.notes,
            isImplicit: line.isImplicit,
            sortOrder: line.sortOrder,
          })),
        });
      }
    }
  }
}
