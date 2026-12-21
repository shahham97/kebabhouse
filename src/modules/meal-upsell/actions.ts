'use server';

import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { defineAction } from '@/lib/action';
import { type StaffActor } from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { CACHE_TAGS, safeRevalidateTag } from '@/lib/cache';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';
import { mergeStoreFeatureConfig } from '@/lib/store-config';
import { MEAL_UPSELL_GROUP_TAGS } from './types';

function requireStaffActor(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new ForbiddenError('Staff session required');
  }
  return actor as StaffActor;
}

function revalidateMealUpsellCaches() {
  safeRevalidateTag(CACHE_TAGS.deals);
  safeRevalidateTag(CACHE_TAGS.settings);
  safeRevalidateTag(CACHE_TAGS.menu);
  revalidatePath('/admin/deals');
  revalidatePath('/menu');
  revalidatePath('/');
}

const saveMealUpsellConfigSchema = z.object({
  enabled: z.boolean(),
  badgeText: z.string().trim().min(1, 'Badge text is required').max(40),
  title: z.string().trim().min(1, 'Pop-up headline is required').max(120),
  subtitle: z.string().trim().max(240).default(''),
  excludedCategoryIds: z.array(z.string().min(1)).default([]),
  excludedProductIds: z.array(z.string().min(1)).default([]),
  mealModifierGroupIds: z.array(z.string().min(1)).default([]),
  frequency: z.enum(['EVERY_ELIGIBLE_ADD', 'ONCE_PER_SESSION']).default('EVERY_ELIGIBLE_ADD'),
});

export const saveMealUpsellConfigAction = defineAction({
  name: 'admin.mealUpsell.saveConfig',
  permission: 'deals.manage',
  schema: saveMealUpsellConfigSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUnique({
      where: { id: staff.storeId },
      select: { brandingJson: true },
    });
    if (!store) throw new NotFoundError('Store not found');

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      mealUpsellPopup: {
        enabled: input.enabled,
        badgeText: input.badgeText,
        title: input.title,
        subtitle: input.subtitle,
        excludedCategoryIds: [...new Set(input.excludedCategoryIds)],
        excludedProductIds: [...new Set(input.excludedProductIds)],
        mealModifierGroupIds: [...new Set(input.mealModifierGroupIds)],
        frequency: input.frequency,
      },
    });

    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as Prisma.InputJsonValue },
    });

    await writeAudit(staff, 'admin.mealUpsell.saveConfig', {
      entity: 'store',
      entityId: staff.storeId,
      after: nextBranding.mealUpsellPopup,
    });

    revalidateMealUpsellCaches();
    return { saved: true };
  },
});

const createMealUpsellOptionSchema = z.object({
  label: z.string().trim().min(1, 'Option label is required').max(120),
  description: z.string().trim().max(240).optional().default(''),
  badgeText: z.string().trim().max(32).optional().default(''),
  groupTag: z.enum(MEAL_UPSELL_GROUP_TAGS).default('MEAL'),
  offerVariantId: z.string().min(1, 'Primary variant is required'),
  secondaryVariantId: z.string().trim().optional().nullable(),
  offerPriceCents: z.number().int().min(0, 'Offer price must be >= 0'),
  active: z.boolean().optional().default(true),
});

export const createMealUpsellOptionAction = defineAction({
  name: 'admin.mealUpsell.createOption',
  permission: 'deals.manage',
  schema: createMealUpsellOptionSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const secondaryId = input.secondaryVariantId?.trim() || null;
    if (secondaryId && secondaryId === input.offerVariantId) {
      throw new ValidationError('Primary and secondary variants must be different items');
    }

    const primaryVariant = await db.variant.findFirst({
      where: { id: input.offerVariantId, product: { storeId: staff.storeId } },
      select: { id: true },
    });
    if (!primaryVariant) {
      throw new NotFoundError('Selected primary variant was not found');
    }

    if (secondaryId) {
      const secondaryVariant = await db.variant.findFirst({
        where: { id: secondaryId, product: { storeId: staff.storeId } },
        select: { id: true },
      });
      if (!secondaryVariant) {
        throw new NotFoundError('Selected secondary variant was not found');
      }
    }

    const maxSort = await db.mealUpsellOption.aggregate({
      where: { storeId: staff.storeId },
      _max: { sortOrder: true },
    });

    const created = await db.mealUpsellOption.create({
      data: {
        storeId: staff.storeId,
        label: input.label,
        description: input.description,
        badgeText: input.badgeText,
        groupTag: input.groupTag,
        offerVariantId: input.offerVariantId,
        secondaryVariantId: secondaryId,
        offerPriceCents: input.offerPriceCents,
        active: input.active,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    });

    await writeAudit(staff, 'admin.mealUpsell.createOption', {
      entity: 'meal_upsell_option',
      entityId: created.id,
      after: { label: created.label, offerPriceCents: created.offerPriceCents, groupTag: created.groupTag },
    });

    revalidateMealUpsellCaches();
    return { id: created.id, label: created.label };
  },
});

const toggleMealUpsellOptionSchema = z.object({
  id: z.string().min(1),
});

export const toggleMealUpsellOptionAction = defineAction({
  name: 'admin.mealUpsell.toggleOption',
  permission: 'deals.manage',
  schema: toggleMealUpsellOptionSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.mealUpsellOption.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Meal upsell option not found');

    const updated = await db.mealUpsellOption.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    await writeAudit(staff, 'admin.mealUpsell.toggleOption', {
      entity: 'meal_upsell_option',
      entityId: updated.id,
      before: { active: existing.active },
      after: { active: updated.active },
    });

    revalidateMealUpsellCaches();
    return { id: updated.id, label: updated.label, active: updated.active };
  },
});

const deleteMealUpsellOptionSchema = z.object({
  id: z.string().min(1),
});

export const deleteMealUpsellOptionAction = defineAction({
  name: 'admin.mealUpsell.deleteOption',
  permission: 'deals.manage',
  schema: deleteMealUpsellOptionSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.mealUpsellOption.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Meal upsell option not found');

    await db.mealUpsellOption.delete({
      where: { id: existing.id },
    });

    await writeAudit(staff, 'admin.mealUpsell.deleteOption', {
      entity: 'meal_upsell_option',
      entityId: existing.id,
      before: { label: existing.label },
    });

    revalidateMealUpsellCaches();
    return { id: existing.id, label: existing.label };
  },
});
