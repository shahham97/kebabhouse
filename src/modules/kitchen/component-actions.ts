'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { defineAction } from '@/lib/action';
import type { StaffActor } from '@/lib/auth';
import { CACHE_TAGS, safeRevalidateTag } from '@/lib/cache';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';

function requireStaffActor(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new ForbiddenError('Staff session required');
  }
  return actor as StaffActor;
}

const kitchenComponentRowSchema = z.object({
  stationId: z.string().min(1, 'Station is required'),
  label: z.string().trim().min(1, 'Component label is required').max(120),
  quantityPerBase: z.coerce.number().int().min(1).max(100),
  scaleWithGuests: z.boolean().default(true),
});

export const saveProductKitchenComponentsAction = defineAction({
  name: 'admin.catalog.saveProductKitchenComponents',
  permission: 'catalog.manage',
  schema: z.object({
    productId: z.string().min(1),
    components: z.array(kitchenComponentRowSchema).max(40),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const product = await db.product.findFirst({
      where: { id: input.productId, storeId: staff.storeId },
      select: { id: true, name: true },
    });
    if (!product) {
      throw new NotFoundError('Product not found');
    }

    const stationIds = [...new Set(input.components.map((c) => c.stationId))];
    if (stationIds.length > 0) {
      const validStations = await db.station.findMany({
        where: { storeId: staff.storeId, id: { in: stationIds } },
        select: { id: true },
      });
      if (validStations.length !== stationIds.length) {
        throw new ValidationError('One or more selected stations do not exist');
      }
    }

    await db.productKitchenComponent.deleteMany({
      where: { productId: product.id },
    });
    if (input.components.length > 0) {
      await db.productKitchenComponent.createMany({
        data: input.components.map((c, idx) => ({
          productId: product.id,
          stationId: c.stationId,
          label: c.label,
          quantityPerBase: c.quantityPerBase,
          scaleWithGuests: c.scaleWithGuests,
          sortOrder: idx,
        })),
      });
    }

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/station', 'layout');

    return {
      productId: product.id,
      count: input.components.length,
    };
  },
});

export const updateModifierGroupStationAction = defineAction({
  name: 'admin.catalog.updateModifierGroupStation',
  permission: 'catalog.manage',
  schema: z.object({
    modifierGroupId: z.string().min(1),
    stationId: z.string().trim().nullable(),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const group = await db.modifierGroup.findFirst({
      where: { id: input.modifierGroupId, storeId: staff.storeId },
      select: { id: true, name: true },
    });
    if (!group) {
      throw new NotFoundError('Modifier group not found');
    }

    let resolvedStationId: string | null = null;
    if (input.stationId) {
      const st = await db.station.findFirst({
        where: { id: input.stationId, storeId: staff.storeId },
        select: { id: true },
      });
      if (!st) {
        throw new ValidationError('Selected station does not exist');
      }
      resolvedStationId = st.id;
    }

    await db.modifierGroup.update({
      where: { id: group.id },
      data: { stationId: resolvedStationId },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/station', 'layout');

    return {
      modifierGroupId: group.id,
      stationId: resolvedStationId,
    };
  },
});
