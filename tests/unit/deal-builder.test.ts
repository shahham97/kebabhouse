import { describe, expect, it } from 'vitest';
import {
  allocateDealUnitPrices,
  buildDealBundleId,
  parseDealBuildersMap,
  resolveDealBuilderPlan,
  validateAndAllocateDealBundle,
  type DealCatalogCategory,
} from '@/lib/deal-builder';

const CATALOG: DealCatalogCategory[] = [
  {
    id: 'cat-pizzas',
    name: 'Gourmet Pizzas',
    slug: 'gourmet-pizzas',
    products: [
      {
        id: 'p-cheese',
        name: 'Cheese Pizza',
        slug: 'pizza-cheese',
        description: 'Feta & mozzarella',
        imageUrl: '/images/turkish-pizza.jpg',
        categoryId: 'cat-pizzas',
        tags: ['halal', 'veg'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [
          { id: 'v-cheese-reg', name: 'Regular', priceCents: 1600, isOrderable: true },
          { id: 'v-cheese-lrg', name: 'Large', priceCents: 2000, isOrderable: true },
        ],
      },
      {
        id: 'p-meatlovers',
        name: 'Meatlovers Pizza',
        slug: 'pizza-meatlovers',
        description: 'Chicken, lamb, salami',
        imageUrl: '/images/turkish-pizza.jpg',
        categoryId: 'cat-pizzas',
        tags: ['halal', 'popular'],
        spicyLevel: 0,
        isBestSeller: true,
        variants: [
          { id: 'v-meat-reg', name: 'Regular', priceCents: 1800, isOrderable: true },
          { id: 'v-meat-lrg', name: 'Large', priceCents: 2800, isOrderable: true },
        ],
      },
      {
        id: 'p-hawaiian',
        name: 'Hawaiian Pizza',
        slug: 'pizza-hawaiian',
        description: 'Salami & pineapple',
        imageUrl: '/images/turkish-pizza.jpg',
        categoryId: 'cat-pizzas',
        tags: ['halal'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [
          { id: 'v-haw-reg', name: 'Regular', priceCents: 1600, isOrderable: true },
          { id: 'v-haw-lrg', name: 'Large', priceCents: 2600, isOrderable: true },
        ],
      },
    ],
  },
  {
    id: 'cat-sides',
    name: 'Sides',
    slug: 'sides',
    products: [
      {
        id: 'p-chips',
        name: 'Hot Chips',
        slug: 'side-chips',
        description: 'Crispy chips',
        imageUrl: '/images/sides-chips.jpg',
        categoryId: 'cat-sides',
        tags: ['halal', 'veg'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [
          { id: 'v-chips-reg', name: 'Regular', priceCents: 600, isOrderable: true },
          { id: 'v-chips-lrg', name: 'Large', priceCents: 800, isOrderable: true },
        ],
      },
    ],
  },
  {
    id: 'cat-entrees',
    name: 'Hot Entrees',
    slug: 'hot-entrees',
    products: [
      {
        id: 'p-parma',
        name: 'Crumbed Parmesan Chicken (6 pcs)',
        slug: 'entree-parmesan-chicken',
        description: 'Golden crumbed parmesan chicken',
        imageUrl: '/images/sides-chips.jpg',
        categoryId: 'cat-entrees',
        tags: ['halal'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [{ id: 'v-parma-std', name: 'Standard', priceCents: 1500, isOrderable: true }],
      },
    ],
  },
  {
    id: 'cat-drinks',
    name: 'Drinks',
    slug: 'drinks',
    products: [
      {
        id: 'p-bottles-125',
        name: 'Bottles (1.25L)',
        slug: 'drink-bottles-125l',
        description: '1.25L family soft drink',
        imageUrl: '/images/sides-chips.jpg',
        categoryId: 'cat-drinks',
        tags: ['halal', 'veg'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [
          { id: 'v-125-coke', name: 'Coca-Cola Regular', priceCents: 500, isOrderable: true },
          { id: 'v-125-zero', name: 'Coca-Cola Zero', priceCents: 500, isOrderable: true },
        ],
      },
      {
        id: 'p-cans-375',
        name: 'Cans (375ml)',
        slug: 'drink-cans-375ml',
        description: '375ml cans',
        imageUrl: '/images/sides-chips.jpg',
        categoryId: 'cat-drinks',
        tags: ['halal', 'veg'],
        spicyLevel: 0,
        isBestSeller: false,
        variants: [
          { id: 'v-can-coke', name: 'Coca-Cola Regular', priceCents: 350, isOrderable: true },
          { id: 'v-can-solo', name: 'Solo Zero', priceCents: 350, isOrderable: true },
        ],
      },
    ],
  },
  {
    id: 'cat-hsp',
    name: 'Snack Packs',
    slug: 'snack-packs',
    products: [
      {
        id: 'p-hsp-chicken',
        name: 'Chicken Snack Pack',
        slug: 'chicken-snack-pack',
        description: 'Chicken HSP',
        imageUrl: '/images/hsp-box.jpg',
        categoryId: 'cat-hsp',
        tags: ['halal'],
        spicyLevel: 0,
        isBestSeller: true,
        variants: [
          { id: 'v-hsp-reg', name: 'Regular', priceCents: 1800, isOrderable: true },
          { id: 'v-hsp-lrg', name: 'Large', priceCents: 2200, isOrderable: true },
        ],
      },
    ],
  },
  {
    id: 'cat-kebabs',
    name: 'Kebab Rolls',
    slug: 'kebab-rolls',
    products: [
      {
        id: 'p-keb-chicken',
        name: 'Chicken Kebab Roll',
        slug: 'chicken-kebab-roll',
        description: 'Chicken kebab',
        imageUrl: '/images/kebab-wrap.jpg',
        categoryId: 'cat-kebabs',
        tags: ['halal'],
        spicyLevel: 0,
        isBestSeller: true,
        variants: [{ id: 'v-keb-std', name: 'Standard', priceCents: 1600, isOrderable: true }],
      },
    ],
  },
];

describe('deal-builder engine', () => {
  it('infers Party Platter with 3 locked Large pizzas, Chips OR 3 Parmesan Chicken, and 1 x 1.25L Bottle', () => {
    const plan = resolveDealBuilderPlan(
      {
        id: 'deal-party',
        name: 'Party Platter',
        slug: 'party-platter',
        description: '3 Large Pizzas, Large Chips OR 3 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
        imageUrl: '/images/turkish-pizza.jpg',
        priceCents: 8500,
        badgeText: 'GROUP DEAL',
      },
      null,
      CATALOG
    );

    expect(plan.source).toBe('INFERRED');
    expect(plan.interactiveSteps).toHaveLength(3);

    const pizzaStep = plan.interactiveSteps[0]!;
    expect(pizzaStep.requiredQty).toBe(3);
    expect(pizzaStep.lockedSizeLabel).toBe('Large');
    expect(pizzaStep.choices.every((c) => c.variantName === 'Large')).toBe(true);
    expect(pizzaStep.choices.every((c) => c.hideSizeLabel)).toBe(true);

    const sideStep = plan.interactiveSteps[1]!;
    expect(sideStep.requiredQty).toBe(1);
    expect(sideStep.title).toBe('Choose Your Side');
    const parmaChoice = sideStep.choices.find((c) => c.variantId === 'v-parma-std');
    expect(parmaChoice?.portionNote).toBe('Deal portion: 3 pcs');
    expect(sideStep.choices.some((c) => c.variantId === 'v-chips-lrg')).toBe(true);

    const drinkStep = plan.interactiveSteps[2]!;
    expect(drinkStep.requiredQty).toBe(1);
    expect(drinkStep.lockedSizeLabel).toBe('1.25L');
    expect(drinkStep.choices.map((c) => c.displayLabel)).toEqual([
      'Coca-Cola Regular',
      'Coca-Cola Zero',
    ]);
  });

  it('infers Friends Deal (2 Large Pizzas) and Star Pack Deal (1 Large Pizza)', () => {
    const friends = resolveDealBuilderPlan(
      {
        id: 'deal-friends',
        name: 'Friends Deal',
        slug: 'friends-deal',
        description: '2 Large Pizzas, Regular Chips OR 2 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
        imageUrl: '/images/turkish-pizza.jpg',
        priceCents: 6000,
        badgeText: 'POPULAR DEAL',
      },
      null,
      CATALOG
    );
    expect(friends.interactiveSteps[0]?.requiredQty).toBe(2);
    expect(friends.interactiveSteps[1]?.choices.find((c) => c.variantId === 'v-parma-std')?.portionNote).toBe(
      'Deal portion: 2 pcs'
    );

    const starPack = resolveDealBuilderPlan(
      {
        id: 'deal-star',
        name: 'Star Pack Deal',
        slug: 'star-pack-deal',
        description: '1 Large Pizza, Regular Chips OR 2 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
        imageUrl: '/images/turkish-pizza.jpg',
        priceCents: 3500,
        badgeText: 'PIZZA DEAL',
      },
      null,
      CATALOG
    );
    expect(starPack.interactiveSteps[0]?.requiredQty).toBe(1);
  });

  it('infers Late-Night HSP combo and Mates Feast with auto-included fixed chips', () => {
    const hsp = resolveDealBuilderPlan(
      {
        id: 'deal-hsp',
        name: 'Late-Night HSP & Drink Combo',
        slug: 'late-night-hsp-combo',
        description: 'Large Holy Trinity HSP + any ice-cold 375ml can.',
        imageUrl: '/images/hsp-box.jpg',
        priceCents: 2290,
        badgeText: 'SAVE',
      },
      null,
      CATALOG
    );
    expect(hsp.autoIncludedSteps.some((s) => s.choices[0]?.variantId === 'v-hsp-lrg')).toBe(true);
    expect(hsp.interactiveSteps[0]?.choices.map((c) => c.variantId)).toEqual([
      'v-can-coke',
      'v-can-solo',
    ]);

    const mates = resolveDealBuilderPlan(
      {
        id: 'deal-mates',
        name: 'Mates Charcoal Feast for Two',
        slug: 'mates-kebab-feast',
        description: '2 Regular Signature Kebabs + Large Seasoned Chips + 2 Cold Cans.',
        imageUrl: '/images/kebab-wrap.jpg',
        priceCents: 3890,
        badgeText: 'VALUE',
      },
      null,
      CATALOG
    );
    expect(mates.allSteps.some((s) => s.requiredQty === 2 && s.choices[0]?.variantId === 'v-keb-std')).toBe(true);
    expect(mates.allSteps.some((s) => s.requiredQty === 1 && s.choices[0]?.variantId === 'v-chips-lrg')).toBe(true);
    expect(mates.allSteps.some((s) => s.requiredQty === 2 && s.choices[0]?.variantId === 'v-can-coke')).toBe(true);
  });

  it('validates strict quantities and rejects wrong sizes or ineligible items', () => {
    const plan = resolveDealBuilderPlan(
      {
        id: 'deal-party',
        name: 'Party Platter',
        slug: 'party-platter',
        description: '3 Large Pizzas, Large Chips OR 3 Crumbed Parmesan Chicken, and 1 x 1.25L Bottle.',
        imageUrl: null,
        priceCents: 8500,
        badgeText: 'GROUP DEAL',
      },
      null,
      CATALOG
    );

    // Too few pizzas
    const tooFew = validateAndAllocateDealBundle(plan, [
      { variantId: 'v-meat-lrg', quantity: 2 },
      { variantId: 'v-chips-lrg', quantity: 1 },
      { variantId: 'v-125-coke', quantity: 1 },
    ]);
    expect(tooFew.ok).toBe(false);

    // Wrong size (Regular pizza instead of Large)
    const wrongSize = validateAndAllocateDealBundle(plan, [
      { variantId: 'v-meat-reg', quantity: 3 },
      { variantId: 'v-chips-lrg', quantity: 1 },
      { variantId: 'v-125-coke', quantity: 1 },
    ]);
    expect(wrongSize.ok).toBe(false);

    // Valid selection with 3 identical Large pizzas
    const valid = validateAndAllocateDealBundle(plan, [
      { variantId: 'v-meat-lrg', quantity: 3 },
      { variantId: 'v-parma-std', quantity: 1 },
      { variantId: 'v-125-zero', quantity: 1 },
    ]);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      const totalCents = valid.lines.reduce((sum, l) => sum + l.allocatedUnitPriceCents * l.quantity, 0);
      expect(totalCents).toBe(8500);
    }
  });

  it('allocates odd bundle prices to the exact cent across duplicate items', () => {
    const shares = allocateDealUnitPrices(8500, [2800, 2800, 2800]);
    expect(shares).toEqual([2834, 2833, 2833]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(8500);

    const primeShares = allocateDealUnitPrices(3501, [2000, 1500, 500]);
    expect(primeShares.reduce((a, b) => a + b, 0)).toBe(3501);
  });

  it('parses admin-configured dealBuilders map safely and produces deterministic bundle IDs', () => {
    const map = parseDealBuildersMap({
      'deal-1': {
        steps: [
          {
            id: 's1',
            title: 'Pick 3 Large Pizzas',
            requiredQty: 3,
            sourceType: 'CATEGORY',
            categorySlugs: ['gourmet-pizzas'],
            lockedSize: 'Large',
            allowDuplicates: true,
          },
        ],
      },
      invalid: 'bad',
    });
    expect(map['deal-1']?.steps[0]?.requiredQty).toBe(3);
    expect(map.invalid).toBeUndefined();

    const idA = buildDealBundleId('deal-1', ['v-b', 'v-a']);
    const idB = buildDealBundleId('deal-1', ['v-a', 'v-b']);
    const idC = buildDealBundleId('deal-1', ['v-a', 'v-c']);
    expect(idA).toBe(idB);
    expect(idA).not.toBe(idC);
  });
});
