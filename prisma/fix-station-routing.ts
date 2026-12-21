import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  CATEGORY_STATION_MAP,
  COUNTER_SORT_ORDER,
  LUNCH_BOX_STATION_DEF,
  PRODUCT_STATION_OVERRIDES,
} from '../src/modules/orders/station-routing';

const db = new PrismaClient();
const STORE_SLUG = 'star-kebab';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  console.log(
    `[fix-station-routing] Mode: ${dryRun ? 'DRY RUN (no DB writes)' : 'APPLY CHANGES'}`
  );

  const store = await db.store.findUnique({ where: { slug: STORE_SLUG } });
  if (!store) {
    throw new Error(`Store "${STORE_SLUG}" not found`);
  }

  // 1. Inspect existing stations
  const existingStations = await db.station.findMany({
    where: { storeId: store.id },
    orderBy: { sortOrder: 'asc' },
  });
  const stationByCode = new Map(existingStations.map((s) => [s.code.toLowerCase(), s]));

  // 1a. Upsert Lunch Boxes station
  const existingLunchBox = stationByCode.get(LUNCH_BOX_STATION_DEF.code);
  if (!existingLunchBox) {
    console.log(
      `  [STATION CREATE] ${LUNCH_BOX_STATION_DEF.code} -> "${LUNCH_BOX_STATION_DEF.name}" (color=${LUNCH_BOX_STATION_DEF.color}, sortOrder=${LUNCH_BOX_STATION_DEF.sortOrder}, autoComplete=${LUNCH_BOX_STATION_DEF.autoComplete})`
    );
    if (!dryRun) {
      const created = await db.station.create({
        data: {
          storeId: store.id,
          ...LUNCH_BOX_STATION_DEF,
        },
      });
      stationByCode.set(created.code.toLowerCase(), created);
    }
  } else {
    const needsUpdate =
      existingLunchBox.name !== LUNCH_BOX_STATION_DEF.name ||
      existingLunchBox.color !== LUNCH_BOX_STATION_DEF.color ||
      existingLunchBox.sortOrder !== LUNCH_BOX_STATION_DEF.sortOrder ||
      existingLunchBox.autoComplete !== LUNCH_BOX_STATION_DEF.autoComplete ||
      existingLunchBox.active !== LUNCH_BOX_STATION_DEF.active;
    if (needsUpdate) {
      console.log(
        `  [STATION UPDATE] ${LUNCH_BOX_STATION_DEF.code}: name="${existingLunchBox.name}"->"${LUNCH_BOX_STATION_DEF.name}", sortOrder=${existingLunchBox.sortOrder}->${LUNCH_BOX_STATION_DEF.sortOrder}`
      );
      if (!dryRun) {
        const updated = await db.station.update({
          where: { id: existingLunchBox.id },
          data: {
            name: LUNCH_BOX_STATION_DEF.name,
            color: LUNCH_BOX_STATION_DEF.color,
            sortOrder: LUNCH_BOX_STATION_DEF.sortOrder,
            autoComplete: LUNCH_BOX_STATION_DEF.autoComplete,
            active: LUNCH_BOX_STATION_DEF.active,
          },
        });
        stationByCode.set(updated.code.toLowerCase(), updated);
      }
    } else {
      console.log(`  [STATION OK] ${LUNCH_BOX_STATION_DEF.code} already configured.`);
    }
  }

  // 1b. Ensure counter has sortOrder = 7
  const counterStation = stationByCode.get('counter');
  if (!counterStation) {
    throw new Error('Required station "counter" not found for store');
  }
  if (counterStation.sortOrder !== COUNTER_SORT_ORDER) {
    console.log(
      `  [STATION UPDATE] counter: sortOrder ${counterStation.sortOrder} -> ${COUNTER_SORT_ORDER}`
    );
    if (!dryRun) {
      const updated = await db.station.update({
        where: { id: counterStation.id },
        data: { sortOrder: COUNTER_SORT_ORDER },
      });
      stationByCode.set('counter', updated);
    }
  } else {
    console.log(`  [STATION OK] counter already has sortOrder=${COUNTER_SORT_ORDER}.`);
  }

  // Verify all required target station codes exist (allowing lunch-box placeholder in dry-run)
  const requiredCodes = new Set([
    ...Object.values(CATEGORY_STATION_MAP),
    ...Object.values(PRODUCT_STATION_OVERRIDES),
  ]);
  for (const code of requiredCodes) {
    if (!stationByCode.has(code) && !(dryRun && code === LUNCH_BOX_STATION_DEF.code)) {
      throw new Error(`Required station code "${code}" not found in DB`);
    }
  }

  const getStationId = (code: string): string => {
    const st = stationByCode.get(code);
    if (st) return st.id;
    if (dryRun && code === LUNCH_BOX_STATION_DEF.code) return '<NEW:lunch-box>';
    throw new Error(`Missing station "${code}"`);
  };

  // 2. Update Category.defaultStationId for every mapped category
  const targetSlugs = Object.keys(CATEGORY_STATION_MAP);
  const categories = await db.category.findMany({
    where: { storeId: store.id, slug: { in: targetSlugs } },
    include: { defaultStation: { select: { code: true, name: true } } },
    orderBy: { sortOrder: 'asc' },
  });

  let categoryUpdates = 0;
  const managedCategoryIds: string[] = [];

  for (const cat of categories) {
    managedCategoryIds.push(cat.id);
    const targetCode = CATEGORY_STATION_MAP[cat.slug];
    if (!targetCode) continue;
    const targetStationId = getStationId(targetCode);
    const currentCode = cat.defaultStation?.code ?? 'null';

    if (cat.defaultStationId !== targetStationId) {
      categoryUpdates++;
      console.log(
        `  [CATEGORY UPDATE] ${cat.slug} ("${cat.name}"): ${currentCode} -> ${targetCode}`
      );
      if (!dryRun) {
        await db.category.update({
          where: { id: cat.id },
          data: { defaultStationId: targetStationId },
        });
      }
    } else {
      console.log(`  [CATEGORY OK] ${cat.slug} ("${cat.name}") already -> ${targetCode}`);
    }
  }

  const foundSlugs = new Set(categories.map((c) => c.slug));
  for (const slug of targetSlugs) {
    if (!foundSlugs.has(slug)) {
      console.log(`  [CATEGORY SKIP] "${slug}" not present in DB`);
    }
  }

  // 3. Clear redundant Product.stationId and Variant.stationId across managed categories,
  //    EXCEPT explicit product overrides (e.g. kids-chicken-nuggets -> fryer).
  const managedProducts = await db.product.findMany({
    where: { storeId: store.id, categoryId: { in: managedCategoryIds } },
    select: {
      id: true,
      slug: true,
      name: true,
      stationId: true,
      variants: { select: { id: true, name: true, stationId: true } },
    },
  });

  const productIdsToClear: string[] = [];
  const productOverridesToSet: Array<{ id: string; slug: string; name: string; targetCode: string; targetId: string }> = [];
  const variantIdsToClear: string[] = [];

  for (const prod of managedProducts) {
    const overrideCode = PRODUCT_STATION_OVERRIDES[prod.slug];
    if (overrideCode) {
      const targetId = getStationId(overrideCode);
      if (prod.stationId !== targetId) {
        productOverridesToSet.push({
          id: prod.id,
          slug: prod.slug,
          name: prod.name,
          targetCode: overrideCode,
          targetId,
        });
      }
    } else if (prod.stationId !== null) {
      productIdsToClear.push(prod.id);
    }

    for (const v of prod.variants) {
      if (v.stationId !== null) {
        variantIdsToClear.push(v.id);
      }
    }
  }

  console.log(
    `  [PRODUCTS] Clear redundant Product.stationId=null on ${productIdsToClear.length} product(s)`
  );
  for (const ov of productOverridesToSet) {
    console.log(
      `  [PRODUCT OVERRIDE] ${ov.slug} ("${ov.name}") -> ${ov.targetCode}`
    );
  }
  console.log(
    `  [VARIANTS] Clear redundant Variant.stationId=null on ${variantIdsToClear.length} variant(s)`
  );

  if (!dryRun) {
    if (productIdsToClear.length > 0) {
      await db.product.updateMany({
        where: { id: { in: productIdsToClear } },
        data: { stationId: null },
      });
    }
    for (const ov of productOverridesToSet) {
      await db.product.update({
        where: { id: ov.id },
        data: { stationId: ov.targetId },
      });
    }
    if (variantIdsToClear.length > 0) {
      await db.variant.updateMany({
        where: { id: { in: variantIdsToClear } },
        data: { stationId: null },
      });
    }
  }

  console.log(
    JSON.stringify({
      ok: true,
      dryRun,
      categoryUpdates,
      productsCleared: productIdsToClear.length,
      productOverridesApplied: productOverridesToSet.length,
      variantsCleared: variantIdsToClear.length,
    })
  );
}

main()
  .catch((err) => {
    console.error('[fix-station-routing] ERROR:', err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
