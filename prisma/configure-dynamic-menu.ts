import { db } from '../src/lib/db';

async function upsertModifierGroupWithOptions(args: {
  storeId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  required: boolean;
  allowDuplicates: boolean;
  sortOrder: number;
  options: Array<{ name: string; priceDeltaCents: number; isDefault?: boolean }>;
}) {
  let group = await db.modifierGroup.findFirst({
    where: { storeId: args.storeId, name: args.name },
    include: { options: true },
  });

  if (!group) {
    group = await db.modifierGroup.create({
      data: {
        storeId: args.storeId,
        name: args.name,
        minSelect: args.minSelect,
        maxSelect: args.maxSelect,
        required: args.required,
        allowDuplicates: args.allowDuplicates,
        sortOrder: args.sortOrder,
      },
      include: { options: true },
    });
  } else {
    group = await db.modifierGroup.update({
      where: { id: group.id },
      data: {
        minSelect: args.minSelect,
        maxSelect: args.maxSelect,
        required: args.required,
        allowDuplicates: args.allowDuplicates,
      },
      include: { options: true },
    });
  }

  for (let i = 0; i < args.options.length; i++) {
    const opt = args.options[i]!;
    const existing = group.options.find(
      (o) => o.name.toLowerCase() === opt.name.toLowerCase()
    );
    if (existing) {
      await db.modifierOption.update({
        where: { id: existing.id },
        data: {
          priceDeltaCents: opt.priceDeltaCents,
          active: true,
        },
      });
    } else {
      await db.modifierOption.create({
        data: {
          modifierGroupId: group.id,
          name: opt.name,
          priceDeltaCents: opt.priceDeltaCents,
          isDefault: opt.isDefault ?? false,
          active: true,
          soldOut: false,
          sortOrder: group.options.length + i,
        },
      });
    }
  }

  return group;
}

async function linkGroupToProduct(
  productId: string,
  modifierGroupId: string,
  scaleWithGuests: boolean,
  sortOrder: number
) {
  await db.productModifierGroup.upsert({
    where: { productId_modifierGroupId: { productId, modifierGroupId } },
    update: { scaleWithGuests, sortOrder },
    create: { productId, modifierGroupId, scaleWithGuests, sortOrder },
  });
}

async function main() {
  const store = await db.store.findUniqueOrThrow({ where: { slug: 'star-kebab' } });
  const storeId = store.id;

  // =========================================================================
  // 1. VIDEO 1: Paired Upsell Rule — Homemade Dips -> Add Bread for $5 (Save $2)
  // =========================================================================
  const dipsCategory = await db.category.findFirst({
    where: { storeId, slug: 'homemade-dips' },
  });
  const breadProduct = await db.product.findFirst({
    where: {
      storeId,
      name: { in: ['Garlic Herb Bread', 'Plain Turkish Bread'] },
    },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  });

  if (dipsCategory && breadProduct?.variants[0]) {
    const offerVariant = breadProduct.variants[0];
    const existingRule = await db.productUpsellRule.findFirst({
      where: {
        storeId,
        triggerCategoryId: dipsCategory.id,
        offerVariantId: offerVariant.id,
      },
    });
    if (!existingRule) {
      await db.productUpsellRule.create({
        data: {
          storeId,
          title: 'Save $2 and add a Bread for just $5',
          badgeText: 'SAVE $2',
          triggerCategoryId: dipsCategory.id,
          offerVariantId: offerVariant.id,
          offerPriceCents: 500,
          active: true,
          sortOrder: 0,
        },
      });
      console.log('✓ Created Dips -> Bread ($5, Save $2) upsell rule');
    } else {
      console.log('✓ Dips -> Bread upsell rule already exists');
    }
  }

  // =========================================================================
  // 2. VIDEO 2: Choice of Salads (Tabouli +$0.50 + paid extras) & attach to Lunch Boxes
  // =========================================================================
  const saladsGroup = await db.modifierGroup.findFirst({
    where: { storeId, name: 'Choice of Salads' },
    include: { options: true },
  });
  const saucesGroup = await db.modifierGroup.findFirst({
    where: { storeId, name: 'Choice of Sauces (Max 3)' },
  });

  if (saladsGroup) {
    await db.modifierGroup.update({
      where: { id: saladsGroup.id },
      data: { maxSelect: 8 },
    });

    const saladUpdates = [
      { name: 'Tabouli', priceDeltaCents: 50 },
      { name: 'Jalapeños', priceDeltaCents: 50 },
      { name: 'Olives', priceDeltaCents: 50 },
      { name: 'Feta Cheese', priceDeltaCents: 150 },
    ];

    for (let i = 0; i < saladUpdates.length; i++) {
      const target = saladUpdates[i]!;
      const existing = saladsGroup.options.find(
        (o) => o.name.toLowerCase() === target.name.toLowerCase()
      );
      if (existing) {
        await db.modifierOption.update({
          where: { id: existing.id },
          data: { priceDeltaCents: target.priceDeltaCents, active: true },
        });
      } else {
        await db.modifierOption.create({
          data: {
            modifierGroupId: saladsGroup.id,
            name: target.name,
            priceDeltaCents: target.priceDeltaCents,
            isDefault: false,
            active: true,
            soldOut: false,
            sortOrder: saladsGroup.options.length + i,
          },
        });
      }
    }
    console.log('✓ Updated Choice of Salads (Tabouli +$0.50 & paid extras)');

    // Attach Choice of Salads (and Sauces) to all Lunch Boxes
    const lunchBoxCat = await db.category.findFirst({
      where: { storeId, slug: 'lunch-boxes' },
      include: { products: { select: { id: true } } },
    });
    if (lunchBoxCat) {
      for (const prod of lunchBoxCat.products) {
        await linkGroupToProduct(prod.id, saladsGroup.id, false, 0);
        if (saucesGroup) {
          await linkGroupToProduct(prod.id, saucesGroup.id, false, 1);
        }
      }
      console.log(`✓ Attached Choice of Salads to ${lunchBoxCat.products.length} Lunch Boxes`);
    }
  }

  // =========================================================================
  // 3. VIDEO 3: Banquets — Per-Person Pricing, Min Guests & Scaled Choices
  // =========================================================================
  const [pideProducts, dipProducts, pizzaProducts] = await Promise.all([
    db.product.findMany({
      where: { storeId, category: { slug: 'turkish-pides' }, active: true },
      orderBy: { sortOrder: 'asc' },
      select: { name: true },
    }),
    db.product.findMany({
      where: { storeId, category: { slug: 'homemade-dips' }, active: true },
      orderBy: { sortOrder: 'asc' },
      select: { name: true },
    }),
    db.product.findMany({
      where: { storeId, category: { slug: 'gourmet-pizzas' }, active: true },
      orderBy: { sortOrder: 'asc' },
      take: 14,
      select: { name: true },
    }),
  ]);

  const pideOptions = pideProducts.map((p) => ({ name: p.name, priceDeltaCents: 0 }));
  const vegPideOptions = pideProducts
    .filter((p) => /spinach|veggie|cheese/i.test(p.name))
    .map((p) => ({ name: p.name, priceDeltaCents: 0 }));
  const dipOptions = dipProducts.map((d) => ({ name: d.name, priceDeltaCents: 0 }));
  const pizzaOptions = pizzaProducts.map((p) => ({ name: p.name, priceDeltaCents: 0 }));

  const pidePick1 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Turkish Pide (Pick 1)',
    minSelect: 1,
    maxSelect: 1,
    required: true,
    allowDuplicates: true,
    sortOrder: 20,
    options: pideOptions,
  });

  const pidePick2 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Large Turkish Pides (Pick 2)',
    minSelect: 2,
    maxSelect: 2,
    required: true,
    allowDuplicates: true,
    sortOrder: 21,
    options: pideOptions,
  });

  const vegPidePick1 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Vegetarian Pide (Pick 1)',
    minSelect: 1,
    maxSelect: 1,
    required: true,
    allowDuplicates: true,
    sortOrder: 22,
    options: vegPideOptions.length > 0 ? vegPideOptions : pideOptions,
  });

  const dipsPick2 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Dips (Pick 2)',
    minSelect: 2,
    maxSelect: 2,
    required: true,
    allowDuplicates: true,
    sortOrder: 23,
    options: dipOptions,
  });

  const dipsPick4 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Dips (Pick 4)',
    minSelect: 4,
    maxSelect: 4,
    required: true,
    allowDuplicates: true,
    sortOrder: 24,
    options: dipOptions,
  });

  const pizzaPick2 = await upsertModifierGroupWithOptions({
    storeId,
    name: 'Choice of Large Gourmet Pizzas (Pick 2)',
    minSelect: 2,
    maxSelect: 2,
    required: true,
    allowDuplicates: true,
    sortOrder: 25,
    options: pizzaOptions,
  });

  const banquetConfigs: Array<{
    match: RegExp;
    pricePerPersonCents: number;
    minGuests: number;
    baseGroupSize: number;
    groups: Array<{ id: string; scale: boolean }>;
  }> = [
    {
      match: /Banquet 1\b/i,
      pricePerPersonCents: 3500,
      minGuests: 2,
      baseGroupSize: 2,
      groups: [
        { id: pidePick1.id, scale: true },
        { id: dipsPick2.id, scale: true },
      ],
    },
    {
      match: /Banquet 2\b/i,
      pricePerPersonCents: 4500,
      minGuests: 4,
      baseGroupSize: 4,
      groups: [
        { id: pidePick2.id, scale: true },
        { id: dipsPick4.id, scale: true },
      ],
    },
    {
      match: /Banquet 3\b/i,
      pricePerPersonCents: 3500,
      minGuests: 2,
      baseGroupSize: 2,
      groups: [
        { id: vegPidePick1.id, scale: true },
        { id: dipsPick2.id, scale: true },
      ],
    },
    {
      match: /Banquet 4\b/i,
      pricePerPersonCents: 3500,
      minGuests: 2,
      baseGroupSize: 2,
      groups: [{ id: dipsPick2.id, scale: true }],
    },
    {
      match: /Banquet 5\b/i,
      pricePerPersonCents: 2500,
      minGuests: 6,
      baseGroupSize: 6,
      groups: [
        { id: pidePick2.id, scale: true },
        { id: pizzaPick2.id, scale: true },
      ],
    },
    {
      match: /Banquet 6\b/i,
      pricePerPersonCents: 2500,
      minGuests: 4,
      baseGroupSize: 4,
      groups: [
        { id: pizzaPick2.id, scale: true },
        { id: pidePick2.id, scale: true },
      ],
    },
  ];

  const banquets = await db.product.findMany({
    where: { storeId, category: { slug: 'banquets' } },
    include: { variants: true },
  });

  for (const b of banquets) {
    const cfg = banquetConfigs.find((c) => c.match.test(b.name));
    if (!cfg) continue;

    await db.product.update({
      where: { id: b.id },
      data: {
        pricingMode: 'PER_PERSON',
        minQuantity: cfg.minGuests,
        baseGroupSize: cfg.baseGroupSize,
      },
    });

    for (const v of b.variants) {
      await db.variant.update({
        where: { id: v.id },
        data: { priceCents: cfg.pricePerPersonCents },
      });
    }

    for (let idx = 0; idx < cfg.groups.length; idx++) {
      const g = cfg.groups[idx]!;
      await linkGroupToProduct(b.id, g.id, g.scale, idx);
    }
    console.log(
      `✓ Configured ${b.name}: $${(cfg.pricePerPersonCents / 100).toFixed(2)}/person (min ${cfg.minGuests})`
    );
  }
}

main()
  .then(() => {
    console.log('Done configuring dynamic menu data!');
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
