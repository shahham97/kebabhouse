import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const STORE_SLUG = 'star-kebab';

interface BanquetComponentSeed {
  stationCode: 'grill' | 'pizza' | 'fryer' | 'kebab' | 'counter';
  label: string;
  quantityPerBase: number;
  scaleWithGuests: boolean;
}

interface BanquetSeedConfig {
  slug: string;
  nameMatch: RegExp;
  minQuantity: number;
  baseGroupSize: number;
  pricePerPersonCents: number;
  components: BanquetComponentSeed[];
}

const MODIFIER_GROUP_STATION_MAP: Record<string, 'pizza' | 'fryer'> = {
  'Choice of Turkish Pide (Pick 1)': 'pizza',
  'Choice of Large Turkish Pides (Pick 2)': 'pizza',
  'Choice of Vegetarian Pide (Pick 1)': 'pizza',
  'Choice of Large Gourmet Pizzas (Pick 2)': 'pizza',
  'Choice of Dips (Pick 2)': 'fryer',
  'Choice of Dips (Pick 4)': 'fryer',
};

const BANQUET_SEEDS: BanquetSeedConfig[] = [
  {
    slug: 'banquet-1',
    nameMatch: /^Banquet 1\b/i,
    minQuantity: 2,
    baseGroupSize: 2,
    pricePerPersonCents: 3500,
    components: [
      { stationCode: 'grill', label: 'Chicken Skewers', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'grill', label: 'Lamb Skewers', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'grill', label: 'Turkish Rice & Veg', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Zucchini Balls', quantityPerBase: 2, scaleWithGuests: true },
    ],
  },
  {
    slug: 'banquet-2',
    nameMatch: /^Banquet 2\b/i,
    minQuantity: 4,
    baseGroupSize: 4,
    pricePerPersonCents: 4500,
    components: [
      { stationCode: 'grill', label: 'Chicken Skewers', quantityPerBase: 4, scaleWithGuests: true },
      { stationCode: 'grill', label: 'Lamb Skewers', quantityPerBase: 4, scaleWithGuests: true },
      { stationCode: 'grill', label: 'Turkish Rice & Veg', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Parma Chicken', quantityPerBase: 4, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Feta Rolls', quantityPerBase: 4, scaleWithGuests: true },
    ],
  },
  {
    slug: 'banquet-3-vegetarian',
    nameMatch: /^Banquet 3\b/i,
    minQuantity: 2,
    baseGroupSize: 2,
    pricePerPersonCents: 3500,
    components: [
      { stationCode: 'grill', label: 'Turkish Rice & Mixed Veg', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Zucchini Balls', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Potato Courgettes', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Spring Rolls', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Falafel', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Vine Leaves', quantityPerBase: 4, scaleWithGuests: true },
    ],
  },
  {
    slug: 'banquet-4',
    nameMatch: /^Banquet 4\b/i,
    minQuantity: 2,
    baseGroupSize: 2,
    pricePerPersonCents: 3500,
    components: [
      { stationCode: 'kebab', label: 'Shaved Lamb & Shaved Chicken', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'grill', label: 'Turkish Rice & Salad', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'pizza', label: 'Plain Turkish Bread', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Parma Chicken', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Potato Courgettes', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Spring Rolls', quantityPerBase: 2, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Falafel', quantityPerBase: 2, scaleWithGuests: true },
    ],
  },
  {
    slug: 'banquet-5',
    nameMatch: /^Banquet 5\b/i,
    minQuantity: 6,
    baseGroupSize: 6,
    pricePerPersonCents: 2500,
    components: [
      { stationCode: 'pizza', label: 'Garlic Pizza', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Parma Chicken', quantityPerBase: 6, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Zucchini Balls', quantityPerBase: 6, scaleWithGuests: true },
      { stationCode: 'fryer', label: 'Large Chips', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'counter', label: '1.25L Drinks', quantityPerBase: 2, scaleWithGuests: true },
    ],
  },
  {
    slug: 'banquet-6-pizza-lover',
    nameMatch: /^Banquet 6\b/i,
    minQuantity: 4,
    baseGroupSize: 4,
    pricePerPersonCents: 2500,
    components: [
      { stationCode: 'fryer', label: 'Large Chips', quantityPerBase: 1, scaleWithGuests: true },
      { stationCode: 'counter', label: '1.25L Drink', quantityPerBase: 1, scaleWithGuests: true },
    ],
  },
];

async function main() {
  const store = await db.store.findUnique({ where: { slug: STORE_SLUG } });
  if (!store) {
    throw new Error(`Store "${STORE_SLUG}" not found`);
  }

  const stations = await db.station.findMany({
    where: { storeId: store.id },
  });
  const stationByCode = new Map(stations.map((s) => [s.code.toLowerCase(), s]));

  const getStationId = (code: string): string => {
    const st = stationByCode.get(code.toLowerCase());
    if (!st) {
      throw new Error(`Required station "${code}" not found for store "${STORE_SLUG}"`);
    }
    return st.id;
  };

  // 1. Set ModifierGroup.stationId for Banquet choice groups
  let updatedGroups = 0;
  for (const [groupName, stationCode] of Object.entries(MODIFIER_GROUP_STATION_MAP)) {
    const targetStationId = getStationId(stationCode);
    const group = await db.modifierGroup.findFirst({
      where: { storeId: store.id, name: groupName },
    });
    if (!group) {
      console.warn(`[seed-banquet-components] ModifierGroup "${groupName}" not found — skipping`);
      continue;
    }
    if (group.stationId !== targetStationId) {
      await db.modifierGroup.update({
        where: { id: group.id },
        data: { stationId: targetStationId },
      });
      updatedGroups += 1;
      console.log(`✓ Routed ModifierGroup "${groupName}" -> ${stationCode}`);
    } else {
      console.log(`• ModifierGroup "${groupName}" already routed -> ${stationCode}`);
    }
  }

  // 2. Configure Banquets 1–6 pricingMode, minQuantity, baseGroupSize, and ProductKitchenComponents
  const banquetProducts = await db.product.findMany({
    where: {
      storeId: store.id,
      OR: [
        { slug: { in: BANQUET_SEEDS.map((b) => b.slug) } },
        { category: { slug: 'banquets' } },
      ],
    },
    include: { variants: true },
  });

  let seededBanquets = 0;
  let totalComponents = 0;

  for (const cfg of BANQUET_SEEDS) {
    const product =
      banquetProducts.find((p) => p.slug === cfg.slug) ??
      banquetProducts.find((p) => cfg.nameMatch.test(p.name));

    if (!product) {
      console.warn(`[seed-banquet-components] Banquet "${cfg.slug}" not found — skipping`);
      continue;
    }

    await db.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: product.id },
        data: {
          pricingMode: 'PER_PERSON',
          minQuantity: cfg.minQuantity,
          baseGroupSize: cfg.baseGroupSize,
        },
      });

      for (const variant of product.variants) {
        if (variant.priceCents !== cfg.pricePerPersonCents) {
          await tx.variant.update({
            where: { id: variant.id },
            data: { priceCents: cfg.pricePerPersonCents },
          });
        }
      }

      // Idempotently replace kitchen components for this banquet
      await tx.productKitchenComponent.deleteMany({
        where: { productId: product.id },
      });

      if (cfg.components.length > 0) {
        await tx.productKitchenComponent.createMany({
          data: cfg.components.map((c, idx) => ({
            productId: product.id,
            stationId: getStationId(c.stationCode),
            label: c.label,
            quantityPerBase: c.quantityPerBase,
            scaleWithGuests: c.scaleWithGuests,
            sortOrder: idx,
          })),
        });
      }
    });

    seededBanquets += 1;
    totalComponents += cfg.components.length;
    console.log(
      `✓ Seeded ${product.name} (${product.slug}): $${(cfg.pricePerPersonCents / 100).toFixed(2)} pp, min ${cfg.minQuantity}, base ${cfg.baseGroupSize}, ${cfg.components.length} kitchen component(s)`
    );
  }

  console.log(
    JSON.stringify({
      ok: true,
      updatedGroups,
      seededBanquets,
      totalComponents,
    })
  );
}

main()
  .catch((err) => {
    console.error('[seed-banquet-components] ERROR:', err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
