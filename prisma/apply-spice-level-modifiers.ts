try {
  process.loadEnvFile('.env');
} catch {
  // .env may already be loaded into environment
}
import { PrismaClient } from '@prisma/client';
import {
  SPICE_LEVEL_GROUP_NAME,
  SPICE_LEVEL_OPTIONS,
  shouldAttachSpiceLevelModifier,
} from '../src/modules/catalog/spice-level';

const db = new PrismaClient();
const STORE_SLUG = 'star-kebab';

async function main() {
  const store = await db.store.findUniqueOrThrow({ where: { slug: STORE_SLUG } });
  const storeId = store.id;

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
  } else {
    spiceGroup = await db.modifierGroup.update({
      where: { id: spiceGroup.id },
      data: {
        minSelect: 0,
        maxSelect: 1,
        required: false,
        allowDuplicates: false,
      },
    });
  }

  for (let i = 0; i < SPICE_LEVEL_OPTIONS.length; i++) {
    const opt = SPICE_LEVEL_OPTIONS[i]!;
    const existing = await db.modifierOption.findFirst({
      where: { modifierGroupId: spiceGroup.id, name: opt.name },
    });
    if (!existing) {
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
    } else {
      await db.modifierOption.update({
        where: { id: existing.id },
        data: {
          priceDeltaCents: opt.priceDeltaCents,
          isDefault: opt.isDefault,
          active: true,
          soldOut: false,
          sortOrder: i,
        },
      });
    }
  }

  const products = await db.product.findMany({
    where: { storeId, active: true },
    include: {
      category: { select: { slug: true, name: true } },
      modifierGroups: { select: { modifierGroupId: true, sortOrder: true } },
    },
    orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }],
  });

  let attachedCount = 0;
  let removedCount = 0;
  const attachedNames: string[] = [];
  const removedNames: string[] = [];

  for (const product of products) {
    const match = shouldAttachSpiceLevelModifier({
      name: product.name,
      slug: product.slug,
      categorySlug: product.category.slug,
    });
    const already = product.modifierGroups.find(
      (pmg) => pmg.modifierGroupId === spiceGroup.id
    );

    if (!match) {
      if (already) {
        await db.productModifierGroup.delete({
          where: {
            productId_modifierGroupId: {
              productId: product.id,
              modifierGroupId: spiceGroup.id,
            },
          },
        });
        removedCount += 1;
        removedNames.push(`${product.category.name}: ${product.name}`);
      }
      continue;
    }

    const maxSort = product.modifierGroups.reduce(
      (max, pmg) => Math.max(max, pmg.sortOrder),
      -1
    );

    await db.productModifierGroup.upsert({
      where: {
        productId_modifierGroupId: {
          productId: product.id,
          modifierGroupId: spiceGroup.id,
        },
      },
      create: {
        productId: product.id,
        modifierGroupId: spiceGroup.id,
        scaleWithGuests: false,
        sortOrder: maxSort + 1,
      },
      update: {},
    });

    if (!already) {
      attachedCount += 1;
      attachedNames.push(`${product.category.name}: ${product.name}`);
    }
  }

  console.log(
    `✅ Spice Level modifier group ("${SPICE_LEVEL_GROUP_NAME}") ensured with ${SPICE_LEVEL_OPTIONS.length} options.`
  );
  console.log(`✅ Attached to ${attachedCount} new products; removed from ${removedCount} excluded products.`);
  for (const line of attachedNames.slice(0, 40)) {
    console.log(`   - ${line}`);
  }
  if (attachedNames.length > 40) {
    console.log(`   ... and ${attachedNames.length - 40} more`);
  }
}

main()
  .catch((err) => {
    console.error('Failed to apply Spice Level modifiers:', err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
