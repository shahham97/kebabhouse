import { Prisma } from '@prisma/client';
import { db } from '../src/lib/db';
import {
  DEFAULT_MEAL_UPSELL_POPUP_CONFIG,
  mergeStoreFeatureConfig,
  parseStoreFeatureConfig,
} from '../src/lib/store-config';

const EXCLUDED_CATEGORY_SLUGS = [
  'beverages',
  'drinks',
  'sides',
  'desserts',
  'banquets',
  'homemade-dips',
];

async function findVariantByPatterns(
  storeId: string,
  productPatterns: RegExp[],
  preferredVariantPatterns: RegExp[] = [],
  preferredCategorySlugs: string[] = []
) {
  const products = await db.product.findMany({
    where: { storeId, active: true },
    include: {
      category: { select: { slug: true } },
      variants: {
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });

  // Sort preferred categories first so beverage/side matches always win over mains
  const sorted = [...products].sort((a, b) => {
    const aPref = preferredCategorySlugs.includes(a.category.slug.toLowerCase()) ? 0 : 1;
    const bPref = preferredCategorySlugs.includes(b.category.slug.toLowerCase()) ? 0 : 1;
    return aPref - bPref;
  });

  for (const pattern of productPatterns) {
    const match = sorted.find(
      (p) => p.variants.length > 0 && pattern.test(`${p.name} ${p.slug}`)
    );
    if (!match) continue;

    for (const vPat of preferredVariantPatterns) {
      const preferred = match.variants.find((v) => vPat.test(v.name));
      if (preferred) return { product: match, variant: preferred };
    }
    return { product: match, variant: match.variants[0]! };
  }
  return null;
}

async function main() {
  const shouldReset = process.argv.includes('--reset');
  const store = await db.store.findUniqueOrThrow({ where: { slug: 'star-kebab' } });
  const storeId = store.id;

  // 1. Resolve excluded categories & "Make It a Meal" modifier group
  const categories = await db.category.findMany({
    where: { storeId },
    select: { id: true, name: true, slug: true },
  });

  const excludedCategoryIds = categories
    .filter(
      (c) =>
        EXCLUDED_CATEGORY_SLUGS.includes(c.slug.toLowerCase()) ||
        /beverage|drink|side|dessert|banquet|dip/i.test(c.name)
    )
    .map((c) => c.id);

  const modifierGroups = await db.modifierGroup.findMany({
    where: { storeId },
    select: { id: true, name: true },
  });

  const mealModifierGroupIds = modifierGroups
    .filter((mg) => /make it a meal/i.test(mg.name))
    .map((mg) => mg.id);

  const existingConfig = parseStoreFeatureConfig(store.brandingJson).mealUpsellPopup;
  const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
    mealUpsellPopup: {
      ...DEFAULT_MEAL_UPSELL_POPUP_CONFIG,
      ...existingConfig,
      enabled: true,
      frequency: 'EVERY_ELIGIBLE_ADD',
      excludedCategoryIds: [...new Set([...existingConfig.excludedCategoryIds, ...excludedCategoryIds])],
      mealModifierGroupIds: [...new Set([...existingConfig.mealModifierGroupIds, ...mealModifierGroupIds])],
    },
  });

  await db.store.update({
    where: { id: storeId },
    data: { brandingJson: nextBranding as Prisma.InputJsonValue },
  });

  console.log(
    `Updated mealUpsellPopup config for ${store.slug}: excludedCategoryIds=${excludedCategoryIds.length}, mealModifierGroupIds=${mealModifierGroupIds.length}`
  );

  // 2. Seed default MealUpsellOption rows only if store currently has 0 options (or --reset)
  if (shouldReset) {
    const deleted = await db.mealUpsellOption.deleteMany({ where: { storeId } });
    console.log(`Reset: deleted ${deleted.count} existing MealUpsellOption rows.`);
  }

  const existingCount = await db.mealUpsellOption.count({ where: { storeId } });
  if (existingCount > 0) {
    console.log(`Store already has ${existingCount} MealUpsellOption rows — skipping default seed.`);
    return;
  }

  const chips = await findVariantByPatterns(
    storeId,
    [/\bhot chips\b/i, /\bchips\b/i, /\bfries\b/i],
    [/regular/i, /small/i],
    ['sides']
  );
  const canDrink = await findVariantByPatterns(
    storeId,
    [/\bcan drink\b/i, /\b375\s*ml\b/i, /\bsoft drink\b/i, /\bcoke\b/i, /\bcan\b/i],
    [/375\s*ml/i, /\bcan\b/i, /regular/i],
    ['beverages', 'drinks']
  );
  const water = await findVariantByPatterns(
    storeId,
    [/\bwater bottle\b/i, /\bbottled water\b/i, /\bwater\b/i],
    [/600\s*ml/i, /bottle/i, /standard/i, /regular/i],
    ['beverages', 'drinks']
  );

  console.log('Resolved variants:', {
    chips: chips ? `${chips.product.name} (${chips.variant.name})` : null,
    canDrink: canDrink ? `${canDrink.product.name} (${canDrink.variant.name})` : null,
    water: water ? `${water.product.name} (${water.variant.name})` : null,
  });

  const toCreate: Array<{
    label: string;
    description: string;
    badgeText: string;
    groupTag: string;
    offerVariantId: string;
    secondaryVariantId: string | null;
    offerPriceCents: number;
    sortOrder: number;
  }> = [];

  if (chips && canDrink) {
    toCreate.push({
      label: 'Make It a Meal (Chips + Can Drink)',
      description: 'Crispy regular hot chips paired with an ice-cold 375ml can drink.',
      badgeText: 'BEST VALUE',
      groupTag: 'MEAL',
      offerVariantId: chips.variant.id,
      secondaryVariantId: canDrink.variant.id,
      offerPriceCents: 500,
      sortOrder: 1,
    });
  }

  if (chips && water) {
    toCreate.push({
      label: 'Make It a Meal (Chips + Water)',
      description: 'Crispy regular hot chips paired with a chilled bottle of water.',
      badgeText: 'FRESH',
      groupTag: 'MEAL',
      offerVariantId: chips.variant.id,
      secondaryVariantId: water.variant.id,
      offerPriceCents: 500,
      sortOrder: 2,
    });
  }

  if (chips) {
    toCreate.push({
      label: 'Add Hot Chips (Regular)',
      description: 'Golden, crispy hot chips seasoned to perfection.',
      badgeText: '',
      groupTag: 'CHIPS',
      offerVariantId: chips.variant.id,
      secondaryVariantId: null,
      offerPriceCents: 500,
      sortOrder: 3,
    });
  }

  if (water) {
    toCreate.push({
      label: 'Add Water Bottle',
      description: 'Chilled bottled spring water.',
      badgeText: '',
      groupTag: 'WATER',
      offerVariantId: water.variant.id,
      secondaryVariantId: null,
      offerPriceCents: 300,
      sortOrder: 4,
    });
  }

  if (canDrink) {
    toCreate.push({
      label: 'Add Can Drink (375ml)',
      description: 'Ice-cold 375ml soft drink can.',
      badgeText: '',
      groupTag: 'DRINK',
      offerVariantId: canDrink.variant.id,
      secondaryVariantId: null,
      offerPriceCents: 300,
      sortOrder: 5,
    });
  }

  for (const row of toCreate) {
    await db.mealUpsellOption.create({
      data: {
        storeId,
        ...row,
        active: true,
      },
    });
  }

  console.log(`Seeded ${toCreate.length} default MealUpsellOption rows.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
