export type DealBuilderSourceType = 'CATEGORY' | 'PRODUCTS' | 'VARIANTS';

export interface DealBuilderStepConfig {
  id: string;
  title: string;
  requiredQty: number;
  sourceType: DealBuilderSourceType;
  categorySlugs?: string[];
  categoryIds?: string[];
  productIds?: string[];
  productSlugs?: string[];
  variantIds?: string[];
  lockedSize?: string | null;
  allowDuplicates?: boolean;
}

export interface DealBuilderConfig {
  steps: DealBuilderStepConfig[];
}

export type DealBuilderConfigMap = Record<string, DealBuilderConfig>;

export interface DealCatalogVariant {
  id: string;
  name: string;
  priceCents: number;
  isOrderable?: boolean;
  soldOut?: boolean;
  active?: boolean;
}

export interface DealCatalogProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  categoryId: string;
  tags: string[];
  spicyLevel: number;
  isBestSeller: boolean;
  soldOut?: boolean;
  variants: DealCatalogVariant[];
}

export interface DealCatalogCategory {
  id: string;
  name: string;
  slug: string;
  products: DealCatalogProduct[];
}

export interface DealMetadataInput {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  priceCents: number;
  badgeText: string;
  items?: Array<{
    variantId: string;
    quantity: number;
    variant?: {
      id: string;
      name: string;
      priceCents?: number;
      product?: {
        id: string;
        name: string;
        imageUrl?: string | null;
      };
    };
  }>;
}

export interface ResolvedDealChoice {
  choiceId: string;
  productId: string;
  productName: string;
  productDescription: string;
  imageUrl: string | null;
  categoryId: string;
  categorySlug: string;
  tags: string[];
  spicyLevel: number;
  isBestSeller: boolean;
  variantId: string;
  variantName: string;
  regularPriceCents: number;
  displayLabel: string;
  displaySubtitle: string;
  hideSizeLabel: boolean;
  portionNote?: string;
}

export interface ResolvedDealStep {
  id: string;
  title: string;
  requiredQty: number;
  lockedSizeLabel: string | null;
  allowDuplicates: boolean;
  choices: ResolvedDealChoice[];
  isAutoIncluded: boolean;
}

export interface ResolvedDealPlan {
  dealId: string;
  dealName: string;
  dealSlug: string;
  dealDescription: string;
  dealImageUrl: string | null;
  dealPriceCents: number;
  dealBadgeText: string;
  source: 'CONFIGURED' | 'DEAL_ITEMS' | 'INFERRED' | 'EMPTY';
  allSteps: ResolvedDealStep[];
  interactiveSteps: ResolvedDealStep[];
  autoIncludedSteps: ResolvedDealStep[];
}

export interface DealSelectionInputLine {
  variantId: string;
  quantity: number;
  modifierOptionIds?: string[];
  notes?: string;
}

export interface AllocatedDealBundleLine {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  categoryId: string;
  quantity: number;
  allocatedUnitPriceCents: number;
  regularPriceCents: number;
  modifierOptionIds: string[];
  notes: string;
  portionNote?: string;
  stepTitle: string;
  displayLabel: string;
  hideSizeLabel: boolean;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function normalizeStringArray(val: unknown, maxItems = 100): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Safely parses `Store.brandingJson.dealBuilders` into a typed map keyed by `deal.id`.
 */
export function parseDealBuildersMap(raw: unknown): DealBuilderConfigMap {
  if (!isRecord(raw)) return {};
  const result: DealBuilderConfigMap = {};

  for (const [dealId, value] of Object.entries(raw)) {
    const cleanDealId = dealId.trim();
    if (!cleanDealId || !isRecord(value) || !Array.isArray(value.steps)) continue;

    const steps: DealBuilderStepConfig[] = [];
    const seenStepIds = new Set<string>();

    for (let i = 0; i < value.steps.length; i++) {
      const entry = value.steps[i];
      if (!isRecord(entry)) continue;

      const rawId = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `step-${i + 1}`;
      const id = seenStepIds.has(rawId) ? `${rawId}-${i + 1}` : rawId;
      seenStepIds.add(id);

      const title =
        typeof entry.title === 'string' && entry.title.trim()
          ? entry.title.trim().slice(0, 100)
          : `Step ${i + 1}`;

      const requiredQty = clampInt(entry.requiredQty, 1, 20, 1);

      const sourceType: DealBuilderSourceType =
        entry.sourceType === 'PRODUCTS' || entry.sourceType === 'VARIANTS'
          ? entry.sourceType
          : 'CATEGORY';

      const lockedSize =
        typeof entry.lockedSize === 'string' && entry.lockedSize.trim()
          ? entry.lockedSize.trim().slice(0, 40)
          : null;

      steps.push({
        id,
        title,
        requiredQty,
        sourceType,
        categorySlugs: normalizeStringArray(entry.categorySlugs),
        categoryIds: normalizeStringArray(entry.categoryIds),
        productIds: normalizeStringArray(entry.productIds),
        productSlugs: normalizeStringArray(entry.productSlugs),
        variantIds: normalizeStringArray(entry.variantIds),
        lockedSize,
        allowDuplicates: typeof entry.allowDuplicates === 'boolean' ? entry.allowDuplicates : true,
      });
    }

    if (steps.length > 0) {
      result[cleanDealId] = { steps };
    }
  }

  return result;
}

const SIZE_VARIANT_NAMES_RE =
  /^(regular|large|small|medium|standard|single|full|full pide|family|family monster|jumbo|large jumbo|mini|extra large|xl|half|half\/half|regular 10"|large 13"|single plate|feast for two)$/i;

function isFlavorContainerProduct(product: DealCatalogProduct): boolean {
  if (product.variants.length <= 1) return false;
  // Products whose variants are flavors rather than sizes (e.g. Bottles (1.25L), Cans (375ml))
  const lowerName = product.name.toLowerCase();
  if (/\b(can|cans|bottle|bottles|juice|juices|drink|drinks|1\.25l|600ml|400ml|375ml|250ml)\b/.test(lowerName)) {
    return true;
  }
  const nonSizeCount = product.variants.filter((v) => !SIZE_VARIANT_NAMES_RE.test(v.name.trim())).length;
  return nonSizeCount >= 2;
}

function isVariantSelectable(variant: DealCatalogVariant, product: DealCatalogProduct): boolean {
  if (product.soldOut) return false;
  if (variant.active === false) return false;
  if (variant.soldOut === true) return false;
  if (variant.isOrderable === false) return false;
  return true;
}

function matchVariantForSize(
  product: DealCatalogProduct,
  lockedSize: string | null | undefined
): DealCatalogVariant[] {
  const selectable = product.variants.filter((v) => isVariantSelectable(v, product));
  if (selectable.length === 0) return [];

  const flavorContainer = isFlavorContainerProduct(product);
  if (!lockedSize) {
    if (flavorContainer) return selectable;
    return [selectable[0]!];
  }

  const normSize = lockedSize.trim().toLowerCase();
  const sizeRe = buildSizeRegex(normSize);

  // If the product name itself already denotes the locked bottle/can size (e.g. "Bottles (1.25L)")
  if (flavorContainer && sizeRe.test(product.name.toLowerCase())) {
    return selectable;
  }

  const exactMatches = selectable.filter((v) => v.name.trim().toLowerCase() === normSize);
  if (exactMatches.length > 0) return exactMatches;

  const partialMatches = selectable.filter((v) => sizeRe.test(v.name.trim().toLowerCase()));
  if (partialMatches.length > 0) return partialMatches;

  // Handle "Standard" / single-variant products when e.g. "Full" or "Regular" was specified
  if (selectable.length === 1) {
    if (normSize === 'full' || normSize === 'standard') return selectable;
    if (normSize === 'regular' && /standard|single|full/i.test(selectable[0]!.name)) return selectable;
  }

  return [];
}

function buildSizeRegex(normSize: string): RegExp {
  const escaped = normSize.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (normSize === '1.25l') return /1\.25\s*l/i;
  if (normSize === '600ml') return /600\s*ml/i;
  if (normSize === '400ml') return /400\s*ml/i;
  if (normSize === '375ml') return /375\s*ml/i;
  if (normSize === 'regular') return /\b(regular|reg|10")\b/i;
  if (normSize === 'large') return /\b(large|lrg|13"|jumbo)\b/i;
  if (normSize === 'small') return /\b(small|sml)\b/i;
  if (normSize === 'family') return /\b(family)\b/i;
  if (normSize === 'full') return /\b(full|standard)\b/i;
  return new RegExp(escaped, 'i');
}

function buildChoice(
  product: DealCatalogProduct,
  variant: DealCatalogVariant,
  categorySlug: string,
  lockedSize: string | null | undefined,
  portionNote?: string
): ResolvedDealChoice {
  const flavorContainer = isFlavorContainerProduct(product);
  const hideSizeLabel = Boolean(lockedSize) || product.variants.length === 1 || flavorContainer;

  const displayLabel = flavorContainer
    ? variant.name
    : portionNote
      ? `${product.name.replace(/\s*\(\d+\s*pcs?\)/i, '')} (${portionNote.replace(/^Deal portion:\s*/i, '')})`
      : product.name;

  const displaySubtitle = flavorContainer
    ? product.name
    : product.description || '';

  return {
    choiceId: `${product.id}::${variant.id}::${portionNote ?? ''}`,
    productId: product.id,
    productName: product.name,
    productDescription: product.description,
    imageUrl: product.imageUrl,
    categoryId: product.categoryId,
    categorySlug,
    tags: product.tags,
    spicyLevel: product.spicyLevel,
    isBestSeller: product.isBestSeller,
    variantId: variant.id,
    variantName: variant.name,
    regularPriceCents: variant.priceCents,
    displayLabel,
    displaySubtitle,
    hideSizeLabel,
    portionNote,
  };
}

function dedupeChoices(choices: ResolvedDealChoice[]): ResolvedDealChoice[] {
  const seen = new Set<string>();
  const out: ResolvedDealChoice[] = [];
  for (const c of choices) {
    if (seen.has(c.variantId)) continue;
    seen.add(c.variantId);
    out.push(c);
  }
  return out;
}

function resolveStepConfig(
  cfg: DealBuilderStepConfig,
  categories: DealCatalogCategory[]
): ResolvedDealStep | null {
  const choices: ResolvedDealChoice[] = [];
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catBySlug = new Map(categories.map((c) => [c.slug, c]));

  const allProductEntries: Array<{ cat: DealCatalogCategory; product: DealCatalogProduct }> = [];
  for (const cat of categories) {
    for (const product of cat.products) {
      allProductEntries.push({ cat, product });
    }
  }

  if (cfg.sourceType === 'VARIANTS' && cfg.variantIds?.length) {
    const allowedSet = new Set(cfg.variantIds);
    for (const { cat, product } of allProductEntries) {
      for (const v of product.variants) {
        if (!allowedSet.has(v.id) || !isVariantSelectable(v, product)) continue;
        choices.push(buildChoice(product, v, cat.slug, cfg.lockedSize));
      }
    }
  } else if (
    cfg.sourceType === 'PRODUCTS' &&
    (cfg.productIds?.length || cfg.productSlugs?.length)
  ) {
    const idSet = new Set(cfg.productIds ?? []);
    const slugSet = new Set(cfg.productSlugs ?? []);
    for (const { cat, product } of allProductEntries) {
      if (!idSet.has(product.id) && !slugSet.has(product.slug)) continue;
      const variants = matchVariantForSize(product, cfg.lockedSize);
      for (const v of variants) {
        choices.push(buildChoice(product, v, cat.slug, cfg.lockedSize));
      }
    }
  } else {
    const matchedCats: DealCatalogCategory[] = [];
    const seenCatIds = new Set<string>();
    for (const id of cfg.categoryIds ?? []) {
      const cat = catById.get(id);
      if (cat && !seenCatIds.has(cat.id)) {
        seenCatIds.add(cat.id);
        matchedCats.push(cat);
      }
    }
    for (const slug of cfg.categorySlugs ?? []) {
      const cat = catBySlug.get(slug);
      if (cat && !seenCatIds.has(cat.id)) {
        seenCatIds.add(cat.id);
        matchedCats.push(cat);
      }
    }
    for (const cat of matchedCats) {
      for (const product of cat.products) {
        const variants = matchVariantForSize(product, cfg.lockedSize);
        for (const v of variants) {
          choices.push(buildChoice(product, v, cat.slug, cfg.lockedSize));
        }
      }
    }
  }

  const uniqueChoices = dedupeChoices(choices);
  if (uniqueChoices.length === 0) return null;

  return {
    id: cfg.id,
    title: cfg.title,
    requiredQty: Math.max(1, Math.min(20, Math.round(cfg.requiredQty))),
    lockedSizeLabel: cfg.lockedSize ?? null,
    allowDuplicates: cfg.allowDuplicates ?? true,
    choices: uniqueChoices,
    isAutoIncluded: uniqueChoices.length === 1,
  };
}

interface ParsedClauseBranch {
  quantity: number;
  size: string | null;
  pieceCount: number | null;
  rawText: string;
}

function splitTopLevelClauses(text: string): string[] {
  const cleaned = text
    .replace(/\r?\n/g, ' + ')
    .replace(/[•·]/g, ' + ')
    .replace(/\band\b/gi, ' + ')
    .replace(/&/g, ' + ')
    .replace(/\+/g, ' |SPLIT| ')
    .replace(/,/g, ' |SPLIT| ');

  return cleaned
    .split('|SPLIT|')
    .map((s) => s.replace(/[.!]+$/, '').trim())
    .filter((s) => s.length >= 2);
}

function parseSingleBranch(branchRaw: string): ParsedClauseBranch {
  let working = branchRaw.trim();
  let size: string | null = null;

  // Detect volume / drink sizes BEFORE extracting item quantity so "1 x 1.25L" keeps qty=1
  if (/1\.25\s*l/i.test(working)) {
    size = '1.25L';
  } else if (/600\s*ml/i.test(working)) {
    size = '600ml';
  } else if (/400\s*ml/i.test(working)) {
    size = '400ml';
  } else if (/375\s*ml/i.test(working)) {
    size = '375ml';
  } else if (/\bfamily\b/i.test(working)) {
    size = 'Family';
  } else if (/\blarge\b|\blrg\b/i.test(working)) {
    size = 'Large';
  } else if (/\bregular\b|\breg\b/i.test(working)) {
    size = 'Regular';
  } else if (/\bsmall\b|\bsml\b/i.test(working)) {
    size = 'Small';
  } else if (/\bfull\b/i.test(working)) {
    size = 'Full';
  }

  // Strip volume tokens for safe quantity detection
  const withoutVolume = working
    .replace(/1\.25\s*l/gi, ' ')
    .replace(/600\s*ml/gi, ' ')
    .replace(/400\s*ml/gi, ' ')
    .replace(/375\s*ml/gi, ' ')
    .replace(/250\s*ml/gi, ' ');

  let quantity = 1;
  const qtyMatch =
    withoutVolume.match(/\bany\s+(\d+)\b/i) ??
    withoutVolume.match(/^\s*(\d+)\s*[x×]\s*/i) ??
    withoutVolume.match(/^\s*(\d+)\s+/);

  if (qtyMatch?.[1]) {
    const parsed = Number.parseInt(qtyMatch[1], 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
      quantity = parsed;
    }
  }

  let pieceCount: number | null = null;
  if (/\b(?:crumbed\s+)?parmesan\s+chicken\b|\bparma\s+chicken\b|\bzucchini\s+balls?\b|\bfalafel\b|\bspring\s+rolls?\b|\bdolma\b|\bvine\s+leaves?\b|\bpotato\s+courgettes?\b/i.test(working)) {
    if (quantity > 1 || qtyMatch?.[1]) {
      pieceCount = quantity;
    }
  }

  working = branchRaw.trim();
  return { quantity, size, pieceCount, rawText: working };
}

function findCategory(categories: DealCatalogCategory[], slugs: string[]): DealCatalogCategory | undefined {
  for (const slug of slugs) {
    const hit = categories.find((c) => c.slug.toLowerCase() === slug.toLowerCase());
    if (hit) return hit;
  }
  return undefined;
}

function resolveBranchToChoices(
  branch: ParsedClauseBranch,
  categories: DealCatalogCategory[]
): { choices: ResolvedDealChoice[]; categoryHint: string; lockedSize: string | null; qty: number } {
  const lower = branch.rawText.toLowerCase();
  const choices: ResolvedDealChoice[] = [];

  const pushFromCategory = (cat: DealCatalogCategory | undefined, size: string | null, filter?: (p: DealCatalogProduct) => boolean) => {
    if (!cat) return;
    for (const p of cat.products) {
      if (filter && !filter(p)) continue;
      for (const v of matchVariantForSize(p, size)) {
        choices.push(buildChoice(p, v, cat.slug, size));
      }
    }
  };

  const pushFromProductsBySlug = (slugs: string[], size: string | null, portionNote?: string) => {
    const slugSet = new Set(slugs.map((s) => s.toLowerCase()));
    for (const cat of categories) {
      for (const p of cat.products) {
        if (!slugSet.has(p.slug.toLowerCase())) continue;
        for (const v of matchVariantForSize(p, size)) {
          choices.push(buildChoice(p, v, cat.slug, size, portionNote));
        }
      }
    }
  };

  // Specific named side/entree items first
  if (/parmesan\s+chicken|parma\s+chicken/.test(lower)) {
    const portionNote = branch.pieceCount ? `Deal portion: ${branch.pieceCount} pcs` : undefined;
    pushFromProductsBySlug(['entree-parmesan-chicken'], null, portionNote);
    if (choices.length === 0) {
      for (const cat of categories) {
        for (const p of cat.products) {
          if (/parmesan\s+chicken|parma/i.test(p.name)) {
            for (const v of matchVariantForSize(p, null)) {
              choices.push(buildChoice(p, v, cat.slug, null, portionNote));
            }
          }
        }
      }
    }
    return { choices: dedupeChoices(choices), categoryHint: 'Side', lockedSize: null, qty: 1 };
  }

  if (/\bchips\b|\bfries\b/.test(lower)) {
    const chipsSize = branch.size ?? (/\blarge\b/.test(lower) ? 'Large' : /\bregular\b/.test(lower) ? 'Regular' : null);
    pushFromProductsBySlug(['side-chips', 'seasoned-hot-chips'], chipsSize);
    if (choices.length === 0) {
      for (const cat of categories) {
        for (const p of cat.products) {
          if (/\bchips\b/i.test(p.name)) {
            for (const v of matchVariantForSize(p, chipsSize)) {
              choices.push(buildChoice(p, v, cat.slug, chipsSize));
            }
          }
        }
      }
    }
    return { choices: dedupeChoices(choices), categoryHint: 'Chips', lockedSize: chipsSize, qty: branch.quantity };
  }

  if (/garlic\s+bread|cheese\s+garlic/.test(lower)) {
    pushFromProductsBySlug(['bread-cheese-garlic', 'bread-garlic-herb'], null);
    if (choices.length === 0) {
      for (const cat of categories) {
        for (const p of cat.products) {
          if (/garlic.*bread/i.test(p.name)) {
            for (const v of matchVariantForSize(p, null)) {
              choices.push(buildChoice(p, v, cat.slug, null));
            }
          }
        }
      }
    }
    return { choices: dedupeChoices(choices), categoryHint: 'Garlic Bread', lockedSize: null, qty: branch.quantity };
  }

  if (/1\.25\s*l/.test(lower)) {
    pushFromProductsBySlug(['drink-bottles-125l', 'bev-bottle-125l'], '1.25L');
    if (choices.length === 0) {
      const drinkCat = findCategory(categories, ['drinks', 'beverages']);
      pushFromCategory(drinkCat, '1.25L', (p) => /1\.25/i.test(p.name) || p.variants.some((v) => /1\.25/i.test(v.name)));
    }
    return { choices: dedupeChoices(choices), categoryHint: '1.25L Drink', lockedSize: '1.25L', qty: branch.quantity };
  }

  if (/600\s*ml/.test(lower)) {
    pushFromProductsBySlug(['drink-bottles-600ml', 'bev-bottle-600ml'], '600ml');
    return { choices: dedupeChoices(choices), categoryHint: '600ml Drink', lockedSize: '600ml', qty: branch.quantity };
  }

  if (/400\s*ml|\bjuice\b/.test(lower)) {
    pushFromProductsBySlug(['drink-bottle-juices-400ml', 'bev-sparkling-juice'], '400ml');
    return { choices: dedupeChoices(choices), categoryHint: 'Juice', lockedSize: '400ml', qty: branch.quantity };
  }

  if (/375\s*ml|\bcan\b|\bcans\b/.test(lower)) {
    pushFromProductsBySlug(['drink-cans-375ml', 'cold-can-375ml', 'bev-can-375ml'], null);
    if (choices.length === 0) {
      const drinkCat = findCategory(categories, ['drinks', 'beverages']);
      pushFromCategory(drinkCat, null, (p) => /\bcan\b|375/i.test(p.name));
    }
    return { choices: dedupeChoices(choices), categoryHint: '375ml Can', lockedSize: '375ml', qty: branch.quantity };
  }

  if (/\bdrink\b|\bdrinks\b|\bbottle\b|\bbottles\b|\bbeverage\b/.test(lower)) {
    const drinkCat = findCategory(categories, ['drinks', 'beverages']);
    pushFromCategory(drinkCat, branch.size);
    return {
      choices: dedupeChoices(choices),
      categoryHint: branch.size ? `${branch.size} Drink` : 'Drink',
      lockedSize: branch.size,
      qty: branch.quantity,
    };
  }

  if (/\bpizza\b|\bpizzas\b/.test(lower)) {
    const gourmetCat = findCategory(categories, ['gourmet-pizzas']);
    if (gourmetCat) {
      pushFromCategory(gourmetCat, branch.size);
    } else {
      const mixedCat = findCategory(categories, ['pizza-pide']);
      pushFromCategory(mixedCat, branch.size, (p) => /pizza/i.test(p.name));
      if (choices.length === 0) pushFromCategory(mixedCat, branch.size);
    }
    return {
      choices: dedupeChoices(choices),
      categoryHint: branch.size ? `${branch.size} Pizza` : 'Pizza',
      lockedSize: branch.size,
      qty: branch.quantity,
    };
  }

  if (/\bpide\b|\bpides\b/.test(lower)) {
    const pideCat = findCategory(categories, ['turkish-pides', 'pizza-pide']);
    // If description names a specific pide (e.g. "Full Spiced Lamb Pide"), match that product
    const specificHits: DealCatalogProduct[] = [];
    if (pideCat) {
      for (const p of pideCat.products) {
        if (!/pide/i.test(p.name) && pideCat.slug === 'pizza-pide') continue;
        const coreTokens = p.name
          .toLowerCase()
          .replace(/\b(turkish|pide|and|&)\b/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 4);
        if (coreTokens.length > 0 && coreTokens.every((t) => lower.includes(t))) {
          specificHits.push(p);
        }
      }
    }
    if (specificHits.length > 0 && pideCat) {
      for (const p of specificHits) {
        for (const v of matchVariantForSize(p, branch.size)) {
          choices.push(buildChoice(p, v, pideCat.slug, branch.size));
        }
      }
    } else {
      pushFromCategory(pideCat, branch.size, (p) => pideCat?.slug === 'turkish-pides' || /pide/i.test(p.name));
    }
    return {
      choices: dedupeChoices(choices),
      categoryHint: branch.size ? `${branch.size} Pide` : 'Pide',
      lockedSize: branch.size,
      qty: branch.quantity,
    };
  }

  if (/\bhsp\b|snack\s+pack/.test(lower)) {
    const hspCat = findCategory(categories, ['snack-packs', 'hsp', 'halal-snack-packs']);
    pushFromCategory(hspCat, branch.size);
    return {
      choices: dedupeChoices(choices),
      categoryHint: branch.size ? `${branch.size} HSP` : 'HSP',
      lockedSize: branch.size,
      qty: branch.quantity,
    };
  }

  if (/\bkebab\b|\bkebabs\b/.test(lower)) {
    const kebabCat = findCategory(categories, ['kebab-rolls', 'kebabs', 'charcoal-kebabs']);
    pushFromCategory(kebabCat, branch.size);
    return {
      choices: dedupeChoices(choices),
      categoryHint: branch.size ? `${branch.size} Kebab` : 'Kebab',
      lockedSize: branch.size,
      qty: branch.quantity,
    };
  }

  if (/\bgozleme\b/.test(lower)) {
    const cat = findCategory(categories, ['gozleme']);
    pushFromCategory(cat, branch.size);
    return { choices: dedupeChoices(choices), categoryHint: 'Gozleme', lockedSize: branch.size, qty: branch.quantity };
  }

  if (/\bburger\b|\bburgers\b/.test(lower)) {
    const cat = findCategory(categories, ['burgers']);
    pushFromCategory(cat, branch.size);
    return { choices: dedupeChoices(choices), categoryHint: 'Burger', lockedSize: branch.size, qty: branch.quantity };
  }

  if (/\bdip\b|\bdips\b|garlic\s+toum/.test(lower)) {
    const cat = findCategory(categories, ['homemade-dips']);
    if (/garlic/.test(lower)) {
      pushFromCategory(cat, null, (p) => /garlic/i.test(p.name));
    } else {
      pushFromCategory(cat, null);
    }
    return { choices: dedupeChoices(choices), categoryHint: 'Dip', lockedSize: null, qty: branch.quantity };
  }

  return { choices: [], categoryHint: '', lockedSize: branch.size, qty: branch.quantity };
}

function pluralizeHint(hint: string, qty: number): string {
  if (qty <= 1 || !hint) return hint;
  if (hint.endsWith('s') || hint === 'HSP' || hint === 'Chips') return hint;
  return `${hint}s`;
}

/**
 * Deterministically infers guided step definitions from a deal's description/name
 * against the store's live catalog (used both as fallback at runtime and for the
 * Admin "Auto-Fill Steps from Description" button).
 */
export function inferDealStepsFromMetadata(
  deal: Pick<DealMetadataInput, 'name' | 'description'>,
  categories: DealCatalogCategory[]
): ResolvedDealStep[] {
  const sourceText = (deal.description || '').trim() || (deal.name || '').trim();
  if (!sourceText) return [];

  const clauses = splitTopLevelClauses(sourceText);
  const steps: ResolvedDealStep[] = [];
  let stepIdx = 1;

  for (const clause of clauses) {
    // Handle "A OR B" branch inside a single step
    if (/\bor\b/i.test(clause)) {
      const branches = clause
        .split(/\bor\b/i)
        .map((b) => b.trim())
        .filter((b) => b.length >= 2);
      const combinedChoices: ResolvedDealChoice[] = [];
      for (const b of branches) {
        const parsed = parseSingleBranch(b);
        const resolved = resolveBranchToChoices(parsed, categories);
        combinedChoices.push(...resolved.choices);
      }
      const uniqueChoices = dedupeChoices(combinedChoices);
      if (uniqueChoices.length > 0) {
        steps.push({
          id: `inferred-${stepIdx}`,
          title: 'Choose Your Side',
          requiredQty: 1,
          lockedSizeLabel: null,
          allowDuplicates: true,
          choices: uniqueChoices,
          isAutoIncluded: uniqueChoices.length === 1,
        });
        stepIdx += 1;
      }
      continue;
    }

    const parsed = parseSingleBranch(clause);
    const resolved = resolveBranchToChoices(parsed, categories);
    if (resolved.choices.length === 0) continue;

    const label = pluralizeHint(resolved.categoryHint, resolved.qty);
    const title =
      resolved.choices.length === 1
        ? `Included: ${resolved.qty}× ${resolved.choices[0]!.displayLabel}`
        : `Choose ${resolved.qty} ${label}`;

    steps.push({
      id: `inferred-${stepIdx}`,
      title,
      requiredQty: Math.max(1, Math.min(20, resolved.qty)),
      lockedSizeLabel: resolved.lockedSize,
      allowDuplicates: true,
      choices: resolved.choices,
      isAutoIncluded: resolved.choices.length === 1,
    });
    stepIdx += 1;
  }

  return steps;
}

/**
 * Converts inferred steps into editable `DealBuilderStepConfig` rows for Admin UI.
 */
export function inferEditableStepConfigs(
  deal: Pick<DealMetadataInput, 'name' | 'description'>,
  categories: DealCatalogCategory[]
): DealBuilderStepConfig[] {
  const inferred = inferDealStepsFromMetadata(deal, categories);
  return inferred.map((step, idx) => {
    const uniqueCatSlugs = [...new Set(step.choices.map((c) => c.categorySlug))];
    const uniqueProductIds = [...new Set(step.choices.map((c) => c.productId))];
    const cat = uniqueCatSlugs.length === 1 ? categories.find((c) => c.slug === uniqueCatSlugs[0]) : undefined;
    const isWholeCategory =
      Boolean(cat) &&
      uniqueProductIds.length >= Math.max(2, Math.floor((cat?.products.length ?? 0) * 0.7));

    if (isWholeCategory && cat) {
      return {
        id: `step-${idx + 1}`,
        title: step.title.replace(/^Included:\s*/i, ''),
        requiredQty: step.requiredQty,
        sourceType: 'CATEGORY' as const,
        categorySlugs: [cat.slug],
        categoryIds: [cat.id],
        lockedSize: step.lockedSizeLabel,
        allowDuplicates: step.allowDuplicates,
      };
    }

    return {
      id: `step-${idx + 1}`,
      title: step.title.replace(/^Included:\s*/i, ''),
      requiredQty: step.requiredQty,
      sourceType: 'PRODUCTS' as const,
      productIds: uniqueProductIds,
      lockedSize: step.lockedSizeLabel,
      allowDuplicates: step.allowDuplicates,
    };
  });
}

/**
 * Resolves the complete guided builder plan for a Deal.
 * Priority: explicit Admin `dealBuilders` config -> `deal.items` -> deterministic metadata inference.
 */
export function resolveDealBuilderPlan(
  deal: DealMetadataInput,
  explicitConfig: DealBuilderConfig | null | undefined,
  categories: DealCatalogCategory[]
): ResolvedDealPlan {
  let source: ResolvedDealPlan['source'] = 'EMPTY';
  let allSteps: ResolvedDealStep[] = [];

  if (explicitConfig && explicitConfig.steps.length > 0) {
    const resolved = explicitConfig.steps
      .map((cfg) => resolveStepConfig(cfg, categories))
      .filter((s): s is ResolvedDealStep => s !== null);
    if (resolved.length > 0) {
      allSteps = resolved;
      source = 'CONFIGURED';
    }
  }

  if (allSteps.length === 0 && deal.items && deal.items.length > 0) {
    const itemSteps: ResolvedDealStep[] = [];
    for (let i = 0; i < deal.items.length; i++) {
      const di = deal.items[i]!;
      const resolved = resolveStepConfig(
        {
          id: `deal-item-${i + 1}`,
          title: `Included item ${i + 1}`,
          requiredQty: Math.max(1, di.quantity),
          sourceType: 'VARIANTS',
          variantIds: [di.variantId],
          allowDuplicates: true,
        },
        categories
      );
      if (resolved) {
        resolved.isAutoIncluded = true;
        resolved.title = `Included: ${di.quantity}× ${resolved.choices[0]!.displayLabel}`;
        itemSteps.push(resolved);
      }
    }
    if (itemSteps.length > 0) {
      allSteps = itemSteps;
      source = 'DEAL_ITEMS';
    }
  }

  if (allSteps.length === 0) {
    const inferred = inferDealStepsFromMetadata(deal, categories);
    if (inferred.length > 0) {
      allSteps = inferred;
      source = 'INFERRED';
    }
  }

  const interactiveSteps = allSteps.filter((s) => !s.isAutoIncluded);
  const autoIncludedSteps = allSteps.filter((s) => s.isAutoIncluded);

  return {
    dealId: deal.id,
    dealName: deal.name,
    dealSlug: deal.slug,
    dealDescription: deal.description,
    dealImageUrl: deal.imageUrl,
    dealPriceCents: deal.priceCents,
    dealBadgeText: deal.badgeText,
    source,
    allSteps,
    interactiveSteps,
    autoIncludedSteps,
  };
}

/**
 * Pure exact-cent bundle price allocator.
 * Distributes `dealPriceCents` across individual units proportionally to their regular prices
 * (or equally if sum is 0), distributing the integer cent remainder 1c per unit so the sum
 * across all returned units equals `dealPriceCents` exactly.
 */
export function allocateDealUnitPrices(
  dealPriceCents: number,
  regularUnitPricesCents: number[]
): number[] {
  const count = regularUnitPricesCents.length;
  if (count === 0) return [];
  const target = Math.max(0, Math.round(dealPriceCents));
  const totalRegular = regularUnitPricesCents.reduce((s, p) => s + Math.max(0, Math.round(p)), 0);

  let rawShares: number[];
  if (totalRegular > 0) {
    rawShares = regularUnitPricesCents.map((p) => (target * Math.max(0, Math.round(p))) / totalRegular);
  } else {
    rawShares = regularUnitPricesCents.map(() => target / count);
  }

  const floored = rawShares.map((s) => Math.floor(s));
  let remainder = target - floored.reduce((s, v) => s + v, 0);

  for (let i = 0; i < count && remainder > 0; i++) {
    floored[i] = (floored[i] ?? 0) + 1;
    remainder -= 1;
  }

  return floored;
}

/**
 * Validates customer selections for a resolved deal plan (exact quantity per step,
 * eligible variants only, duplicate rules) and allocates `plan.dealPriceCents`
 * to the exact cent across grouped output lines.
 */
export function validateAndAllocateDealBundle(
  plan: ResolvedDealPlan,
  selections: DealSelectionInputLine[]
): { ok: true; lines: AllocatedDealBundleLine[] } | { ok: false; error: string } {
  if (plan.allSteps.length === 0) {
    return { ok: false, error: `"${plan.dealName}" is not configured for online ordering yet.` };
  }

  const expectedTotal = plan.allSteps.reduce((sum, step) => sum + step.requiredQty, 0);

  // Expand incoming selections into individual unit slots
  interface UnitEntry {
    variantId: string;
    modifierOptionIds: string[];
    notes: string;
  }
  const units: UnitEntry[] = [];
  for (const sel of selections) {
    const qty = Math.floor(sel.quantity);
    if (!Number.isFinite(qty) || qty < 1) {
      return { ok: false, error: `Invalid item quantity in "${plan.dealName}".` };
    }
    for (let i = 0; i < qty; i++) {
      units.push({
        variantId: sel.variantId,
        modifierOptionIds: [...(sel.modifierOptionIds ?? [])],
        notes: sel.notes?.trim() ?? '',
      });
    }
  }

  if (units.length !== expectedTotal) {
    return {
      ok: false,
      error: `"${plan.dealName}" requires exactly ${expectedTotal} item(s), but received ${units.length}.`,
    };
  }

  // Track which incoming units are still unassigned to a step
  const remainingUnits = units.map((u, idx) => ({ ...u, idx, used: false }));

  // Assign most-constrained steps first (fewer choices first) so overlapping sets resolve cleanly
  const orderedSteps = [...plan.allSteps].sort((a, b) => a.choices.length - b.choices.length);

  interface MatchedUnit {
    unit: UnitEntry;
    choice: ResolvedDealChoice;
    step: ResolvedDealStep;
  }
  const matched: MatchedUnit[] = [];

  for (const step of orderedSteps) {
    const choiceByVariant = new Map(step.choices.map((c) => [c.variantId, c]));
    const pickedForStep: MatchedUnit[] = [];
    const seenVariantInStep = new Set<string>();

    for (const candidate of remainingUnits) {
      if (pickedForStep.length >= step.requiredQty) break;
      if (candidate.used) continue;
      const choice = choiceByVariant.get(candidate.variantId);
      if (!choice) continue;
      if (!step.allowDuplicates && seenVariantInStep.has(candidate.variantId)) continue;

      candidate.used = true;
      seenVariantInStep.add(candidate.variantId);
      pickedForStep.push({ unit: candidate, choice, step });
    }

    if (pickedForStep.length !== step.requiredQty) {
      return {
        ok: false,
        error: `"${plan.dealName}" requires exactly ${step.requiredQty} selection(s) for "${step.title}".`,
      };
    }
    matched.push(...pickedForStep);
  }

  const unused = remainingUnits.find((u) => !u.used);
  if (unused) {
    return {
      ok: false,
      error: `One or more selected items are not eligible for "${plan.dealName}".`,
    };
  }

  // Preserve original unit order when allocating cents for determinism
  const allocatedUnitPrices = allocateDealUnitPrices(
    plan.dealPriceCents,
    matched.map((m) => m.choice.regularPriceCents)
  );

  // Re-group identical (variantId, modifierKey, notes, allocatedUnitPriceCents, portionNote)
  const grouped = new Map<string, AllocatedDealBundleLine>();
  for (let i = 0; i < matched.length; i++) {
    const entry = matched[i]!;
    const unitPrice = allocatedUnitPrices[i] ?? 0;
    const modKey = [...entry.unit.modifierOptionIds].sort().join(',');
    const portionNote = entry.choice.portionNote;
    const cleanNote = entry.unit.notes;
    const groupKey = `${entry.choice.variantId}::${modKey}::${cleanNote}::${unitPrice}::${portionNote ?? ''}`;

    const existing = grouped.get(groupKey);
    if (existing) {
      existing.quantity += 1;
    } else {
      grouped.set(groupKey, {
        variantId: entry.choice.variantId,
        productId: entry.choice.productId,
        productName: entry.choice.productName,
        variantName: entry.choice.variantName,
        imageUrl: entry.choice.imageUrl,
        categoryId: entry.choice.categoryId,
        quantity: 1,
        allocatedUnitPriceCents: unitPrice,
        regularPriceCents: entry.choice.regularPriceCents,
        modifierOptionIds: entry.unit.modifierOptionIds,
        notes: cleanNote,
        portionNote,
        stepTitle: entry.step.title,
        displayLabel: entry.choice.displayLabel,
        hideSizeLabel: entry.choice.hideSizeLabel,
      });
    }
  }

  return { ok: true, lines: [...grouped.values()] };
}

/**
 * Generates a deterministic cart bundle id from the dealId and sorted chosen variantIds.
 * Adding the exact same combo increments bundle count cleanly; different picks create a separate bundle.
 */
export function buildDealBundleId(dealId: string, variantIds: string[]): string {
  const sorted = [...variantIds].sort().join('.');
  // Compact deterministic hash to keep idempotency keys and payload strings short
  let hash = 2166136261;
  const input = `${dealId}::${sorted}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `deal_${dealId.slice(0, 16)}_${hex}`;
}
