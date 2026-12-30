/**
 * Idempotent VPS database update script for Star Kebab menu updates:
 * 1. Price Adjustments: Zucchini Kebab Roll ($16), Falafel Kebab Roll ($16)
 * 2. Remove Spice Level from: Kebabs, Snack Packs, Lunch Boxes, Hot Entrees
 * 3. Add Spice Level to: Sides -> Mixed Vegetables
 * 4. Add Pizza Deals: Star Pack Deal ($35), Friends Deal ($60), Party Platter ($85)
 * 5. Add separate Drinks category with Cans (375ml $3.50), Bottle Juices (400ml $4.50),
 *    Bottles (600ml $4.50), Bottles (1.25L $5.00)
 *
 * Run on the dedicated VPS from /var/www/aus_kebab:
 *   pnpm tsx prisma/apply-menu-updates.ts
 */
try {
  process.loadEnvFile('.env');
} catch {
  // .env may already be loaded into environment
}

import { PrismaClient } from '@prisma/client';
import {
  SPICE_LEVEL_GROUP_NAME,
  SPICE_LEVEL_OPTIONS,
} from '../src/modules/catalog/spice-level';

const db = new PrismaClient();
const STORE_SLUG = 'star-kebab';

const REMOVE_SPICE_CATEGORY_SLUGS = new Set([
  'kebab-rolls',
  'kebabs',
  'charcoal-kebabs',
  'snack-packs',
  'hsp',
  'halal-snack-packs',
  'lunch-boxes',
  'hot-entrees',
]);

const PIZZA_DEALS = [
  {
    name: 'Star Pack Deal',
    slug: 'star-pack-deal',
    description: '1 Large Pizza, Regular Chips OR 2 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
    priceCents: 3500,
    badgeText: 'PIZZA DEAL',
    sortOrder: 1,
  },
  {
    name: 'Friends Deal',
    slug: 'friends-deal',
    description: '2 Large Pizzas, Regular Chips OR 2 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
    priceCents: 6000,
    badgeText: 'POPULAR DEAL',
    sortOrder: 2,
  },
  {
    name: 'Party Platter',
    slug: 'party-platter',
    description: '3 Large Pizzas, Large Chips OR 3 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
    priceCents: 8500,
    badgeText: 'GROUP DEAL',
    sortOrder: 3,
  },
];

const DRINKS_GROUPS: Array<{
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  flavours: string[];
}> = [
  {
    name: 'Cans (375ml)',
    slug: 'drink-cans-375ml',
    description: 'Ice-cold 375ml soft drink cans.',
    priceCents: 350,
    flavours: [
      'Pepsi Max',
      'Sunkist Zero',
      'Mountain Dew',
      '7UP',
      'Schweppes Soda',
      'Coca-Cola Zero',
      'Coca-Cola Regular',
      'Coca-Cola Vanilla',
      'Fanta',
      'Sprite',
      'Solo Zero',
    ],
  },
  {
    name: 'Bottle Juices (400ml)',
    slug: 'drink-bottle-juices-400ml',
    description: 'Refreshing 400ml bottled juices.',
    priceCents: 450,
    flavours: ['Apple Juice', 'Orange Juice'],
  },
  {
    name: 'Bottles (600ml)',
    slug: 'drink-bottles-600ml',
    description: 'Chilled 600ml bottles.',
    priceCents: 450,
    flavours: [
      'Pepsi Max',
      'Coca-Cola Regular',
      'Coca-Cola Zero',
      'Solo Zero',
      'Mountain Dew',
      'Bundaberg Ginger Beer',
      'Powerade',
    ],
  },
  {
    name: 'Bottles (1.25L)',
    slug: 'drink-bottles-125l',
    description: '1.25L family soft drink bottles.',
    priceCents: 500,
    flavours: ['Coca-Cola Regular', 'Coca-Cola Zero', 'Solo Zero', 'Mountain Dew'],
  },
];

async function main() {
  const store = await db.store.findUniqueOrThrow({ where: { slug: STORE_SLUG } });
  const storeId = store.id;

  // 1. Price adjustments: Zucchini Kebab Roll & Falafel Kebab Roll -> $16.00
  const priceUpdated = await db.variant.updateMany({
    where: {
      product: {
        storeId,
        slug: { in: ['zucchini-kebab-roll', 'falafel-kebab-roll'] },
      },
    },
    data: { priceCents: 1600 },
  });
  console.log(`1. Updated ${priceUpdated.count} variant(s) for Zucchini/Falafel Kebab Roll to $16.00`);

  // Ensure Spice Level group exists
  let spiceGroup = await db.modifierGroup.findFirst({
    where: { storeId, name: SPICE_LEVEL_GROUP_NAME },
  });
  if (!spiceGroup) {
    spiceGroup = await db.modifierGroup.create({
      data: {
        storeId,
        name: SPICE_LEVEL_GROUP_NAME,
        minSelect: 0,
        maxSelect: 1,
        required: false,
        allowDuplicates: false,
        sortOrder: 3,
      },
    });
  }
  for (let i = 0; i < SPICE_LEVEL_OPTIONS.length; i++) {
    const opt = SPICE_LEVEL_OPTIONS[i]!;
    const existingOpt = await db.modifierOption.findFirst({
      where: { modifierGroupId: spiceGroup.id, name: opt.name },
    });
    if (!existingOpt) {
      await db.modifierOption.create({
        data: {
          modifierGroupId: spiceGroup.id,
          name: opt.name,
          priceDeltaCents: opt.priceDeltaCents,
          isDefault: opt.isDefault,
          active: true,
          soldOut: false,
          sortOrder: i,
        },
      });
    }
  }

  // 2. Remove Spice Level from Kebabs, Snack Packs, Lunch Boxes, Hot Entrees
  const excludedProducts = await db.product.findMany({
    where: {
      storeId,
      category: { slug: { in: [...REMOVE_SPICE_CATEGORY_SLUGS] } },
    },
    select: { id: true },
  });
  const removedSpice = await db.productModifierGroup.deleteMany({
    where: {
      modifierGroupId: spiceGroup.id,
      productId: { in: excludedProducts.map((p) => p.id) },
    },
  });
  console.log(
    `2. Removed Spice Level from ${removedSpice.count} product(s) in Kebabs, Snack Packs, Lunch Boxes, Hot Entrees`
  );

  // 3. Add Spice Level to Sides -> Mixed Vegetables
  const mixedVeg = await db.product.findFirst({
    where: {
      storeId,
      OR: [
        { slug: 'side-mixed-vegetables' },
        { name: 'Mixed Vegetables', category: { slug: 'sides' } },
      ],
    },
    include: { modifierGroups: { select: { sortOrder: true } } },
  });
  if (mixedVeg) {
    const maxSort = mixedVeg.modifierGroups.reduce((m, g) => Math.max(m, g.sortOrder), -1);
    await db.productModifierGroup.upsert({
      where: {
        productId_modifierGroupId: {
          productId: mixedVeg.id,
          modifierGroupId: spiceGroup.id,
        },
      },
      create: {
        productId: mixedVeg.id,
        modifierGroupId: spiceGroup.id,
        scaleWithGuests: false,
        sortOrder: maxSort + 1,
      },
      update: {},
    });
    console.log('3. Attached Spice Level to Sides -> Mixed Vegetables');
  } else {
    console.warn('3. Mixed Vegetables product not found under Sides — skipped');
  }

  // 4. Add Pizza Deals (upsert by name)
  for (const dealDef of PIZZA_DEALS) {
    const existing = await db.deal.findFirst({
      where: { storeId, name: dealDef.name },
    });
    if (existing) {
      await db.deal.update({
        where: { id: existing.id },
        data: {
          description: dealDef.description,
          priceCents: dealDef.priceCents,
          badgeText: dealDef.badgeText,
          sortOrder: dealDef.sortOrder,
          active: true,
          channels: 'BOTH',
        },
      });
    } else {
      await db.deal.create({
        data: {
          storeId,
          name: dealDef.name,
          slug: dealDef.slug,
          description: dealDef.description,
          priceCents: dealDef.priceCents,
          badgeText: dealDef.badgeText,
          sortOrder: dealDef.sortOrder,
          imageUrl: '/images/turkish-pizza.jpg',
          active: true,
          isFeatured: false,
          channels: 'BOTH',
        },
      });
    }
  }
  console.log(`4. Ensured ${PIZZA_DEALS.length} Pizza Deals (Star Pack $35, Friends $60, Party Platter $85)`);

  // 5. Add separate Drinks category with all flavours & prices
  const counterStation = await db.station.findFirst({
    where: { storeId, code: 'counter' },
    select: { id: true },
  });
  const maxCat = await db.category.aggregate({
    where: { storeId },
    _max: { sortOrder: true },
  });
  const drinksCategory = await db.category.upsert({
    where: { storeId_slug: { storeId, slug: 'drinks' } },
    create: {
      storeId,
      name: 'Drinks',
      slug: 'drinks',
      description: 'Ice-cold cans, bottle juices, 600ml bottles and 1.25L family bottles.',
      imageUrl: '/images/sides-chips.jpg',
      sortOrder: (maxCat._max.sortOrder ?? 10) + 1,
      showInMenu: true,
      defaultStationId: counterStation?.id ?? null,
    },
    update: {
      name: 'Drinks',
      description: 'Ice-cold cans, bottle juices, 600ml bottles and 1.25L family bottles.',
      showInMenu: true,
      defaultStationId: counterStation?.id ?? null,
    },
  });

  for (let pIdx = 0; pIdx < DRINKS_GROUPS.length; pIdx++) {
    const group = DRINKS_GROUPS[pIdx]!;
    const product = await db.product.upsert({
      where: { storeId_slug: { storeId, slug: group.slug } },
      create: {
        storeId,
        categoryId: drinksCategory.id,
        stationId: counterStation?.id ?? null,
        name: group.name,
        slug: group.slug,
        description: group.description,
        imageUrl: '/images/sides-chips.jpg',
        tagsJson: ['halal', 'veg'],
        taxCode: 'GST',
        visibility: 'BOTH',
        active: true,
        soldOut: false,
        isMultiVariant: true,
        sortOrder: pIdx,
      },
      update: {
        categoryId: drinksCategory.id,
        stationId: counterStation?.id ?? null,
        name: group.name,
        description: group.description,
        active: true,
        soldOut: false,
        isMultiVariant: true,
        sortOrder: pIdx,
      },
    });

    for (let vIdx = 0; vIdx < group.flavours.length; vIdx++) {
      const flavour = group.flavours[vIdx]!;
      const sku = `DRK-${group.slug.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}-${flavour.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}-${vIdx}`;
      await db.variant.upsert({
        where: { productId_name: { productId: product.id, name: flavour } },
        create: {
          productId: product.id,
          stationId: counterStation?.id ?? null,
          name: flavour,
          sku,
          priceCents: group.priceCents,
          prepMinutes: 1,
          active: true,
          soldOut: false,
          comingSoon: false,
          sortOrder: vIdx,
        },
        update: {
          priceCents: group.priceCents,
          active: true,
          soldOut: false,
          comingSoon: false,
          sortOrder: vIdx,
        },
      });
    }
  }
  console.log('5. Ensured separate Drinks category with Cans, Bottle Juices, 600ml & 1.25L bottles');
  console.log('All menu updates applied cleanly.');
}

main()
  .catch((err) => {
    console.error('Failed to apply menu updates:', err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
