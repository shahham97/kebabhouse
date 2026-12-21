import 'server-only';
import { db } from '@/lib/db';
import { CACHE_TAGS, withMemoryCache } from '@/lib/cache';
import { parseStoreFeatureConfig } from '@/lib/store-config';
import {
  normalizeMealUpsellGroupTag,
  type AdminMealUpsellData,
  type PublicMealUpsellData,
  type PublicMealUpsellOption,
} from './types';

export async function getPublicMealUpsellData(storeId: string): Promise<PublicMealUpsellData> {
  return withMemoryCache(
    `meal-upsell:public:${storeId}`,
    {
      ttlMs: 15_000,
      staleMs: 30_000,
      tags: [CACHE_TAGS.deals, CACHE_TAGS.settings, CACHE_TAGS.menu],
    },
    async () => {
      const [store, rawOptions] = await Promise.all([
        db.store.findUnique({
          where: { id: storeId },
          select: { brandingJson: true },
        }),
        db.mealUpsellOption.findMany({
          where: { storeId, active: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            offerVariant: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    categoryId: true,
                    imageUrl: true,
                    active: true,
                    soldOut: true,
                  },
                },
              },
            },
            secondaryVariant: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    categoryId: true,
                    imageUrl: true,
                    active: true,
                    soldOut: true,
                  },
                },
              },
            },
          },
        }),
      ]);

      const config = parseStoreFeatureConfig(store?.brandingJson).mealUpsellPopup;

      const options: PublicMealUpsellOption[] = [];
      for (const opt of rawOptions) {
        const primary = opt.offerVariant;
        if (
          !primary ||
          !primary.active ||
          primary.soldOut ||
          primary.comingSoon ||
          !primary.product.active ||
          primary.product.soldOut
        ) {
          continue;
        }

        const secondary = opt.secondaryVariant;
        if (opt.secondaryVariantId) {
          if (
            !secondary ||
            !secondary.active ||
            secondary.soldOut ||
            secondary.comingSoon ||
            !secondary.product.active ||
            secondary.product.soldOut
          ) {
            continue;
          }
        }

        const regularPriceCents = primary.priceCents + (secondary?.priceCents ?? 0);
        const savingsCents = Math.max(0, regularPriceCents - opt.offerPriceCents);

        options.push({
          id: opt.id,
          label: opt.label,
          description: opt.description,
          badgeText: opt.badgeText,
          groupTag: normalizeMealUpsellGroupTag(opt.groupTag),
          offerPriceCents: opt.offerPriceCents,
          regularPriceCents,
          savingsCents,
          sortOrder: opt.sortOrder,
          primaryVariant: {
            id: primary.id,
            productId: primary.product.id,
            productName: primary.product.name,
            variantName: primary.name,
            categoryId: primary.product.categoryId,
            imageUrl: primary.product.imageUrl,
            regularPriceCents: primary.priceCents,
          },
          secondaryVariant: secondary
            ? {
                id: secondary.id,
                productId: secondary.product.id,
                productName: secondary.product.name,
                variantName: secondary.name,
                categoryId: secondary.product.categoryId,
                imageUrl: secondary.product.imageUrl,
                regularPriceCents: secondary.priceCents,
              }
            : null,
        });
      }

      return { config, options };
    }
  );
}

export async function getAdminMealUpsellData(storeId: string): Promise<AdminMealUpsellData> {
  const [store, rawOptions, categories, products, modifierGroups] = await Promise.all([
    db.store.findUnique({
      where: { id: storeId },
      select: { brandingJson: true },
    }),
    db.mealUpsellOption.findMany({
      where: { storeId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        offerVariant: {
          include: {
            product: { select: { name: true } },
          },
        },
        secondaryVariant: {
          include: {
            product: { select: { name: true } },
          },
        },
      },
    }),
    db.category.findMany({
      where: { storeId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, slug: true },
    }),
    db.product.findMany({
      where: { storeId, active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        categoryId: true,
        variants: {
          where: { active: true },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, priceCents: true },
        },
      },
    }),
    db.modifierGroup.findMany({
      where: { storeId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true },
    }),
  ]);

  const config = parseStoreFeatureConfig(store?.brandingJson).mealUpsellPopup;

  const options = rawOptions.map((opt) => {
    const primaryReg = opt.offerVariant.priceCents;
    const secondaryReg = opt.secondaryVariant?.priceCents ?? 0;
    const regularPriceCents = primaryReg + secondaryReg;
    return {
      id: opt.id,
      label: opt.label,
      description: opt.description,
      badgeText: opt.badgeText,
      groupTag: normalizeMealUpsellGroupTag(opt.groupTag),
      offerVariantId: opt.offerVariantId,
      primaryLabel: `${opt.offerVariant.product.name} (${opt.offerVariant.name})`,
      secondaryVariantId: opt.secondaryVariantId,
      secondaryLabel: opt.secondaryVariant
        ? `${opt.secondaryVariant.product.name} (${opt.secondaryVariant.name})`
        : null,
      regularPriceCents,
      offerPriceCents: opt.offerPriceCents,
      savingsCents: Math.max(0, regularPriceCents - opt.offerPriceCents),
      active: opt.active,
      sortOrder: opt.sortOrder,
    };
  });

  return {
    config,
    options,
    categories,
    products,
    modifierGroups,
  };
}
