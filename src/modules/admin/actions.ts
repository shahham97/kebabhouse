'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { defineAction } from '@/lib/action';
import {
  destroyStaffSession,
  getStaffActor,
  hashSecret,
  invalidateStaffSessionCache,
  verifySecret,
  type StaffActor,
} from '@/lib/auth';
import { writeAudit } from '@/lib/audit';
import { unlockDeviceLockoutRecord } from '@/lib/device-lockout';
import { CACHE_TAGS, safeRevalidateTag } from '@/lib/cache';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import {
  deletePaymentSecret,
  PAYMENT_SECRET_KEYS,
  upsertPaymentSecret,
} from '@/lib/secrets';
import { mergeStoreFeatureConfig, parseStoreFeatureConfig } from '@/lib/store-config';
import { publishRealtime } from '@/lib/realtime';
import type { OnlineOrderingControlConfig } from '@/lib/online-ordering';
import type { HomepagePromotionItem } from '@/lib/homepage-promotions';
import { receivePurchaseOrderGoods } from '@/modules/inventory/service';
import { normalizeVariantFlags } from '@/modules/catalog/availability';

function requireStaffActor(actor: { type: string }): StaffActor {
  if (actor.type !== 'staff') {
    throw new ForbiddenError('Staff session required');
  }
  return actor as StaffActor;
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now()}`;
}

// ============================================================
// AUTH / LOGOUT
// ============================================================

export async function adminLogoutAction(): Promise<void> {
  const actor = await getStaffActor();
  if (actor) {
    await writeAudit(actor, 'admin.logout', {
      entity: 'auth',
      entityId: actor.id,
      after: { name: actor.name, email: actor.email },
    });
  }
  await destroyStaffSession('admin');
  redirect('/admin/login');
}

// ============================================================
// CATALOGUE ACTIONS (no hard deletes)
// ============================================================

const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  description: z.string().trim().max(300).optional().default(''),
  defaultStationId: z.string().trim().optional().nullable(),
  showInMenu: z.boolean().optional().default(true),
});

export const createCategoryAction = defineAction({
  name: 'admin.catalog.createCategory',
  permission: 'catalog.manage',
  schema: createCategorySchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const slug = `${slugify(input.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const maxSort = await db.category.aggregate({
      where: { storeId: staff.storeId },
      _max: { sortOrder: true },
    });

    const created = await db.category.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        slug,
        description: input.description,
        defaultStationId: input.defaultStationId || null,
        showInMenu: input.showInMenu,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: created.id, name: created.name };
  },
});

const createProductSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  stationId: z.string().optional().nullable(),
  name: z.string().trim().min(1, 'Product name is required').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  taxCode: z.enum(['GST', 'GST_FREE']).default('GST'),
  visibility: z.enum(['WEB', 'TILL', 'BOTH']).default('BOTH'),
  isBestSeller: z.boolean().optional().default(false),
  isMultiVariant: z.boolean().optional().default(true),
  defaultVariantName: z.string().trim().min(1).max(60).default('Regular'),
  defaultPriceCents: z.number().int().min(0, 'Price must be >= 0'),
  defaultPrepMinutes: z.number().int().min(1).max(180).default(8),
});

export const createProductAction = defineAction({
  name: 'admin.catalog.createProduct',
  permission: 'catalog.manage',
  schema: createProductSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const category = await db.category.findFirst({
      where: { id: input.categoryId, storeId: staff.storeId },
    });
    if (!category) throw new NotFoundError('Category not found');

    const slug = `${slugify(input.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const sku = `SK-${slugify(input.name).slice(0, 8).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const variantLabel = input.isMultiVariant ? input.defaultVariantName : 'Standard';

    const product = await db.product.create({
      data: {
        storeId: staff.storeId,
        categoryId: category.id,
        stationId: input.stationId || null,
        name: input.name,
        slug,
        description: input.description,
        taxCode: input.taxCode,
        visibility: input.visibility,
        isBestSeller: input.isBestSeller,
        isMultiVariant: input.isMultiVariant,
        variants: {
          create: {
            name: variantLabel,
            sku,
            priceCents: input.defaultPriceCents,
            prepMinutes: input.defaultPrepMinutes,
            sortOrder: 0,
          },
        },
      },
      include: { variants: true },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: product.id, name: product.name };
  },
});

const addVariantSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  name: z.string().trim().min(1, 'Variant name is required').max(60),
  sku: z.string().trim().max(40).optional(),
  priceCents: z.number().int().min(0, 'Price must be >= 0'),
  prepMinutes: z.number().int().min(1).max(180).default(8),
});

export const addVariantAction = defineAction({
  name: 'admin.catalog.addVariant',
  permission: 'catalog.manage',
  schema: addVariantSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const product = await db.product.findFirst({
      where: { id: input.productId, storeId: staff.storeId },
      include: { _count: { select: { variants: true } } },
    });
    if (!product) throw new NotFoundError('Product not found');

    const sku =
      input.sku && input.sku.length > 0
        ? input.sku.toUpperCase()
        : `SK-${slugify(product.name).slice(0, 6).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    try {
      const variant = await db.variant.create({
        data: {
          productId: product.id,
          name: input.name,
          sku,
          priceCents: input.priceCents,
          prepMinutes: input.prepMinutes,
          sortOrder: product._count.variants,
        },
      });

      safeRevalidateTag(CACHE_TAGS.menu);
      revalidatePath('/admin/catalog');
      return { id: variant.id, name: variant.name };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('A variant with that name already exists on this product');
      }
      throw err;
    }
  },
});

const toggleIdSchema = z.object({
  id: z.string().min(1),
});

export const toggleProductActiveAction = defineAction({
  name: 'admin.catalog.toggleProductActive',
  permission: 'catalog.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.product.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Product not found');

    const updated = await db.product.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, active: updated.active };
  },
});

export const toggleVariantActiveAction = defineAction({
  name: 'admin.catalog.toggleVariantActive',
  permission: 'catalog.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.variant.findFirst({
      where: { id: input.id, product: { storeId: staff.storeId } },
    });
    if (!existing) throw new NotFoundError('Variant not found');

    const updated = await db.variant.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, active: updated.active };
  },
});

export const toggleProductSoldOutAction = defineAction({
  name: 'admin.catalog.toggleProductSoldOut',
  permission: 'catalog.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.product.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Product not found');

    const updated = await db.product.update({
      where: { id: existing.id },
      data: { soldOut: !existing.soldOut },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, soldOut: updated.soldOut };
  },
});

// ============================================================
// STATIONS ACTIONS
// ============================================================

const createStationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Station code must be at least 2 characters')
    .max(24)
    .regex(/^[a-z0-9-]+$/i, 'Use letters, numbers, and hyphens only'),
  name: z.string().trim().min(1, 'Station name is required').max(60),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex code like #C8401E')
    .default('#C8401E'),
  autoComplete: z.boolean().optional().default(false),
});

export const createStationAction = defineAction({
  name: 'admin.stations.create',
  permission: 'kitchen.configure',
  schema: createStationSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const code = input.code.toLowerCase();
    const maxSort = await db.station.aggregate({
      where: { storeId: staff.storeId },
      _max: { sortOrder: true },
    });

    try {
      const station = await db.station.create({
        data: {
          storeId: staff.storeId,
          code,
          name: input.name,
          color: input.color,
          autoComplete: input.autoComplete,
          sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      safeRevalidateTag(CACHE_TAGS.stations);
      revalidatePath('/admin/stations');
      return { id: station.id, code: station.code };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`Station code "${code}" already exists`);
      }
      throw err;
    }
  },
});

export const toggleStationAutoCompleteAction = defineAction({
  name: 'admin.stations.toggleAutoComplete',
  permission: 'kitchen.configure',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.station.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Station not found');

    const updated = await db.station.update({
      where: { id: existing.id },
      data: { autoComplete: !existing.autoComplete },
    });
    safeRevalidateTag(CACHE_TAGS.stations);
    revalidatePath('/admin/stations');
    return { id: updated.id, autoComplete: updated.autoComplete };
  },
});

// ============================================================
// INVENTORY & RECIPES ACTIONS
// ============================================================

const createInventoryItemSchema = z.object({
  code: z.string().trim().min(2, 'Code is required').max(32),
  name: z.string().trim().min(1, 'Name is required').max(120),
  description: z.string().trim().max(300).optional().default(''),
  unit: z.enum(['kg', 'g', 'L', 'ml', 'piece', 'unit', 'packet', 'box']),
  onHand: z.number().min(0).default(0),
  minThreshold: z.number().min(0).default(5),
  costPerUnitCents: z.number().int().min(0).default(0),
  preferredVendorId: z.string().optional().nullable(),
});

export const createInventoryItemAction = defineAction({
  name: 'admin.inventory.createItem',
  permission: 'inventory.adjust',
  schema: createInventoryItemSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const code = input.code.toUpperCase();

    try {
      const item = await db.inventoryItem.create({
        data: {
          storeId: staff.storeId,
          code,
          name: input.name,
          description: input.description,
          unit: input.unit,
          onHand: new Prisma.Decimal(input.onHand),
          minThreshold: new Prisma.Decimal(input.minThreshold),
          costPerUnitCents: input.costPerUnitCents,
          preferredVendorId: input.preferredVendorId || null,
        },
      });

      if (input.onHand > 0) {
        await db.inventoryTransaction.create({
          data: {
            inventoryItemId: item.id,
            kind: 'COUNT',
            quantity: new Prisma.Decimal(input.onHand),
            unitCostCents: input.costPerUnitCents,
            sourceType: 'COUNT',
            sourceId: `init-${item.id}`,
            actorId: staff.id,
            reason: 'Initial opening stock',
          },
        });
      }

      safeRevalidateTag(CACHE_TAGS.menu);
      revalidatePath('/admin/inventory');
      return { id: item.id, code: item.code };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`Inventory code "${code}" already exists`);
      }
      throw err;
    }
  },
});

const postInventoryAdjustmentSchema = z.object({
  inventoryItemId: z.string().min(1, 'Select an inventory item'),
  kind: z.enum(['ADJUSTMENT', 'WASTE', 'COUNT']),
  quantity: z.number().refine((v) => Number.isFinite(v), 'Invalid quantity'),
  reason: z.string().trim().min(2, 'Provide a reason for the stock movement').max(300),
});

export const postInventoryAdjustmentAction = defineAction({
  name: 'admin.inventory.postAdjustment',
  permission: 'inventory.adjust',
  schema: postInventoryAdjustmentSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const item = await db.inventoryItem.findFirst({
      where: { id: input.inventoryItemId, storeId: staff.storeId },
    });
    if (!item) throw new NotFoundError('Inventory item not found');

    let delta: Prisma.Decimal;
    let sourceType: string;

    if (input.kind === 'WASTE') {
      if (input.quantity <= 0) {
        throw new ValidationError('Waste quantity must be greater than 0');
      }
      delta = new Prisma.Decimal(input.quantity).neg();
      sourceType = 'WASTE';
    } else if (input.kind === 'COUNT') {
      if (input.quantity < 0) {
        throw new ValidationError('Stocktake count cannot be negative');
      }
      delta = new Prisma.Decimal(input.quantity).sub(item.onHand);
      sourceType = 'COUNT';
    } else {
      if (input.quantity === 0) {
        throw new ValidationError('Adjustment delta cannot be 0');
      }
      delta = new Prisma.Decimal(input.quantity);
      sourceType = 'MANUAL';
    }

    const txn = await db.inventoryTransaction.create({
      data: {
        inventoryItemId: item.id,
        kind: input.kind,
        quantity: delta,
        unitCostCents: item.costPerUnitCents,
        sourceType,
        sourceId: crypto.randomUUID(),
        actorId: staff.id,
        reason: input.reason,
      },
    });

    const updated = await db.inventoryItem.update({
      where: { id: item.id },
      data: { onHand: { increment: delta } },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/inventory');
    return { id: txn.id, newOnHand: Number(updated.onHand) };
  },
});

const addRecipeLineSchema = z.object({
  variantId: z.string().min(1, 'Select a product variant'),
  inventoryItemId: z.string().min(1, 'Select an inventory item'),
  quantity: z.number().positive('Quantity must be positive'),
});

export const addRecipeLineAction = defineAction({
  name: 'admin.inventory.addRecipeLine',
  permission: 'inventory.adjust',
  schema: addRecipeLineSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const [variant, item] = await Promise.all([
      db.variant.findFirst({
        where: { id: input.variantId, product: { storeId: staff.storeId } },
      }),
      db.inventoryItem.findFirst({
        where: { id: input.inventoryItemId, storeId: staff.storeId },
      }),
    ]);

    if (!variant) throw new NotFoundError('Product variant not found');
    if (!item) throw new NotFoundError('Inventory item not found');

    const line = await db.recipeLine.create({
      data: {
        variantId: variant.id,
        inventoryItemId: item.id,
        quantity: new Prisma.Decimal(input.quantity),
      },
    });

    revalidatePath('/admin/inventory');
    return { id: line.id };
  },
});

// ============================================================
// VENDORS & PURCHASING ACTIONS
// ============================================================

const createVendorSchema = z.object({
  name: z.string().trim().min(1, 'Vendor name is required').max(120),
  abn: z.string().trim().max(32).optional().default(''),
  contact: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const createVendorAction = defineAction({
  name: 'admin.purchasing.createVendor',
  permission: 'vendors.manage',
  schema: createVendorSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const vendor = await db.vendor.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        abn: input.abn,
        contact: input.contact,
        email: input.email,
        phone: input.phone,
        address: input.address,
        notes: input.notes,
      },
    });
    revalidatePath('/admin/purchasing');
    revalidatePath('/admin/inventory');
    return { id: vendor.id, name: vendor.name };
  },
});

const createPurchaseOrderSchema = z.object({
  vendorId: z.string().min(1, 'Select a vendor'),
  invoiceRef: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        orderedQty: z.number().positive('Ordered qty must be positive'),
        unitCostCents: z.number().int().min(0),
      })
    )
    .min(1, 'Add at least one line item'),
});

export const createPurchaseOrderAction = defineAction({
  name: 'admin.purchasing.createPO',
  permission: 'purchasing.receive',
  schema: createPurchaseOrderSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const vendor = await db.vendor.findFirst({
      where: { id: input.vendorId, storeId: staff.storeId },
    });
    if (!vendor) throw new NotFoundError('Vendor not found');

    const totalCents = input.lines.reduce(
      (sum, l) => sum + Math.round(l.orderedQty * l.unitCostCents),
      0
    );
    const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const po = await db.purchaseOrder.create({
      data: {
        storeId: staff.storeId,
        vendorId: vendor.id,
        number: poNumber,
        status: 'ORDERED',
        invoiceRef: input.invoiceRef,
        notes: input.notes,
        totalCents,
        lines: {
          create: input.lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            orderedQty: new Prisma.Decimal(l.orderedQty),
            unitCostCents: l.unitCostCents,
          })),
        },
      },
    });

    revalidatePath('/admin/purchasing');
    return { id: po.id, number: po.number };
  },
});

const receivePoGoodsSchema = z.object({
  purchaseOrderId: z.string().min(1),
  invoiceRef: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: z.string().min(1),
        receivedQty: z.number().min(0),
      })
    )
    .min(1),
});

export const receivePoGoodsAction = defineAction({
  name: 'admin.purchasing.receiveGoods',
  permission: 'purchasing.receive',
  schema: receivePoGoodsSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const po = await db.purchaseOrder.findFirst({
      where: { id: input.purchaseOrderId, storeId: staff.storeId },
    });
    if (!po) throw new NotFoundError('Purchase order not found');

    const nonZeroLines = input.lines.filter((l) => l.receivedQty > 0);
    if (nonZeroLines.length === 0) {
      throw new ValidationError('Enter a received quantity greater than 0 for at least one line');
    }

    const result = await receivePurchaseOrderGoods(db, {
      purchaseOrderId: po.id,
      invoiceRef: input.invoiceRef,
      notes: input.notes,
      actorId: staff.id,
      lines: nonZeroLines,
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/purchasing');
    revalidatePath('/admin/inventory');
    return result;
  },
});

// ============================================================
// DEALS & COUPONS ACTIONS
// ============================================================

const dealBuilderStepSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(100),
  requiredQty: z.number().int().min(1).max(20),
  sourceType: z.enum(['CATEGORY', 'PRODUCTS', 'VARIANTS']),
  categorySlugs: z.array(z.string().trim().min(1)).optional(),
  categoryIds: z.array(z.string().trim().min(1)).optional(),
  productIds: z.array(z.string().trim().min(1)).optional(),
  productSlugs: z.array(z.string().trim().min(1)).optional(),
  variantIds: z.array(z.string().trim().min(1)).optional(),
  lockedSize: z.string().trim().max(40).nullable().optional(),
  allowDuplicates: z.boolean().optional().default(true),
});

const createDealSchema = z.object({
  name: z.string().trim().min(1, 'Deal name is required').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  priceCents: z.number().int().min(0),
  badgeText: z.string().trim().max(32).optional().default('HOT DEAL'),
  channels: z.enum(['WEB', 'TILL', 'BOTH']).default('BOTH'),
  isFeatured: z.boolean().optional().default(false),
  builderSteps: z.array(dealBuilderStepSchema).max(12).optional(),
});

export const createDealAction = defineAction({
  name: 'admin.deals.createDeal',
  permission: 'deals.manage',
  schema: createDealSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const slug = `${slugify(input.name)}-${crypto.randomBytes(2).toString('hex')}`;

    if (input.isFeatured) {
      await Promise.all([
        db.deal.updateMany({ where: { storeId: staff.storeId, isFeatured: true }, data: { isFeatured: false } }),
        db.product.updateMany({ where: { storeId: staff.storeId, isFeaturedHero: true }, data: { isFeaturedHero: false } }),
      ]);
    }

    const deal = await db.deal.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        slug,
        description: input.description,
        imageUrl: input.imageUrl?.trim() || null,
        priceCents: input.priceCents,
        badgeText: input.badgeText || 'HOT DEAL',
        channels: input.channels,
        active: true,
        isFeatured: input.isFeatured ?? false,
      },
    });

    if (input.builderSteps && input.builderSteps.length > 0) {
      const store = await db.store.findUniqueOrThrow({
        where: { id: staff.storeId },
        select: { brandingJson: true },
      });
      const currentBuilders = parseStoreFeatureConfig(store.brandingJson).dealBuilders;
      const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
        dealBuilders: {
          ...currentBuilders,
          [deal.id]: { steps: input.builderSteps },
        },
      });
      await db.store.update({
        where: { id: staff.storeId },
        data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
      });
    }

    safeRevalidateTag(CACHE_TAGS.deals);
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    revalidatePath('/deals');
    revalidatePath('/menu');
    return { id: deal.id, name: deal.name };
  },
});

const updateDealSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Deal name is required').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  priceCents: z.number().int().min(0),
  badgeText: z.string().trim().max(32).optional().default('HOT DEAL'),
  channels: z.enum(['WEB', 'TILL', 'BOTH']).default('BOTH'),
  builderSteps: z.array(dealBuilderStepSchema).max(12).optional(),
});

export const updateDealAction = defineAction({
  name: 'admin.deals.updateDeal',
  permission: 'deals.manage',
  schema: updateDealSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.deal.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Deal not found');

    const updated = await db.deal.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        description: input.description,
        imageUrl: input.imageUrl?.trim() || null,
        priceCents: input.priceCents,
        badgeText: input.badgeText || 'HOT DEAL',
        channels: input.channels,
      },
    });

    if (input.builderSteps !== undefined) {
      const store = await db.store.findUniqueOrThrow({
        where: { id: staff.storeId },
        select: { brandingJson: true },
      });
      const currentBuilders = { ...parseStoreFeatureConfig(store.brandingJson).dealBuilders };
      if (input.builderSteps.length > 0) {
        currentBuilders[existing.id] = { steps: input.builderSteps };
      } else {
        delete currentBuilders[existing.id];
      }
      const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
        dealBuilders: currentBuilders,
      });
      await db.store.update({
        where: { id: staff.storeId },
        data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
      });
    }

    safeRevalidateTag(CACHE_TAGS.deals);
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    revalidatePath('/deals');
    revalidatePath('/menu');
    return { id: updated.id, name: updated.name };
  },
});

const updateSpendRewardSchema = z.object({
  enabled: z.boolean(),
  badgeText: z.string().trim().max(40).default('SPECIAL OFFER'),
  title: z.string().trim().min(1, 'Banner headline is required').max(160),
  subtitle: z.string().trim().max(320).default(''),
  minSpendCents: z.number().int().min(0),
  rewardVariantId: z.string().trim().max(80).default(''),
  claimMode: z.enum(['PROMPT', 'AUTO_ADD']).default('PROMPT'),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
});

export const updateSpendRewardAction = defineAction({
  name: 'admin.deals.updateSpendReward',
  permission: 'deals.manage',
  schema: updateSpendRewardSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    if (input.enabled) {
      if (!input.rewardVariantId) {
        throw new ValidationError('Select a free reward menu item before enabling this offer');
      }
      if (input.minSpendCents <= 0) {
        throw new ValidationError('Minimum spend must be greater than $0.00');
      }
      const variant = await db.variant.findFirst({
        where: { id: input.rewardVariantId, active: true, product: { storeId: staff.storeId, active: true } },
        select: { id: true },
      });
      if (!variant) {
        throw new NotFoundError('Selected free reward menu item was not found');
      }
    }

    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { brandingJson: true },
    });

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      spendReward: {
        enabled: input.enabled,
        badgeText: input.badgeText || 'SPECIAL OFFER',
        title: input.title,
        subtitle: input.subtitle,
        minSpendCents: input.minSpendCents,
        rewardVariantId: input.rewardVariantId,
        claimMode: input.claimMode,
        startsAt: input.startsAt ?? null,
        endsAt: input.endsAt ?? null,
      },
    });

    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
    });

    safeRevalidateTag(CACHE_TAGS.deals);
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    revalidatePath('/menu');
    revalidatePath('/deals');
    revalidatePath('/checkout');

    return { enabled: input.enabled };
  },
});

export const toggleDealFeaturedAction = defineAction({
  name: 'admin.deals.toggleDealFeatured',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.deal.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Deal not found');

    const nextFeatured = !existing.isFeatured;
    if (nextFeatured) {
      await Promise.all([
        db.deal.updateMany({ where: { storeId: staff.storeId, isFeatured: true }, data: { isFeatured: false } }),
        db.product.updateMany({ where: { storeId: staff.storeId, isFeaturedHero: true }, data: { isFeaturedHero: false } }),
      ]);
    }

    const updated = await db.deal.update({
      where: { id: existing.id },
      data: { isFeatured: nextFeatured },
    });

    safeRevalidateTag(CACHE_TAGS.deals);
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    revalidatePath('/deals');
    return { id: updated.id, isFeatured: updated.isFeatured };
  },
});

export const toggleProductFeaturedHeroAction = defineAction({
  name: 'admin.catalog.toggleProductFeaturedHero',
  permission: 'catalog.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.product.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Product not found');

    const nextFeatured = !existing.isFeaturedHero;

    const updated = await db.product.update({
      where: { id: existing.id },
      data: { isFeaturedHero: nextFeatured },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/catalog');
    revalidatePath('/');
    return { id: updated.id, isFeaturedHero: updated.isFeaturedHero };
  },
});

export const toggleDealAction = defineAction({
  name: 'admin.deals.toggleDeal',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.deal.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Deal not found');

    const updated = await db.deal.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    return { id: updated.id, active: updated.active };
  },
});

const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Coupon code is required')
    .max(32)
    .regex(/^[A-Z0-9_-]+$/i, 'Use letters, numbers, underscores or hyphens'),
  kind: z.enum(['PERCENT', 'FIXED']),
  value: z.number().int().positive('Discount value must be positive'),
  minSpendCents: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().optional().nullable(),
  firstOrderOnly: z.boolean().optional().default(false),
});

export const createCouponAction = defineAction({
  name: 'admin.deals.createCoupon',
  permission: 'deals.manage',
  schema: createCouponSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    if (input.kind === 'PERCENT' && input.value > 100) {
      throw new ValidationError('Percentage discount cannot exceed 100%');
    }

    const code = input.code.toUpperCase();
    try {
      const coupon = await db.coupon.create({
        data: {
          storeId: staff.storeId,
          code,
          kind: input.kind,
          value: input.value,
          minSpendCents: input.minSpendCents,
          maxUses: input.maxUses ?? null,
          firstOrderOnly: input.firstOrderOnly,
          active: true,
        },
      });

      safeRevalidateTag(CACHE_TAGS.deals);
      revalidatePath('/admin/deals');
      return { id: coupon.id, code: coupon.code };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`Coupon code "${code}" already exists`);
      }
      throw err;
    }
  },
});

export const toggleCouponAction = defineAction({
  name: 'admin.deals.toggleCoupon',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.coupon.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Coupon not found');

    const updated = await db.coupon.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    return { id: updated.id, active: updated.active };
  },
});

// ============================================================
// FINANCE ACTIONS
// ============================================================

const createExpenseSchema = z.object({
  category: z.string().trim().min(1, 'Category is required').max(60),
  description: z.string().trim().min(2, 'Description is required').max(300),
  amountCents: z.number().int().positive('Amount must be greater than $0.00'),
  method: z.enum(['CASH', 'CARD_EFTPOS', 'BANK']).default('BANK'),
});

export const createExpenseAction = defineAction({
  name: 'admin.finance.createExpense',
  permission: 'finance.view',
  schema: createExpenseSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const expense = await db.expense.create({
      data: {
        storeId: staff.storeId,
        category: input.category,
        description: input.description,
        amountCents: input.amountCents,
        actorId: staff.id,
      },
    });

    await db.financialTransaction.create({
      data: {
        storeId: staff.storeId,
        direction: 'OUTFLOW',
        category: 'EXPENSE',
        method: input.method,
        amountCents: input.amountCents,
        sourceType: 'EXPENSE',
        sourceId: expense.id,
        note: `${input.category}: ${input.description}`,
      },
    });

    revalidatePath('/admin/finance');
    return { id: expense.id };
  },
});

// ============================================================
// STAFF & DYNAMIC RBAC ACTIONS
// ============================================================

const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name is required').max(60),
  description: z.string().trim().max(250).optional().default(''),
  maxDiscountPct: z.number().int().min(0).max(100).default(0),
});

export const createRoleAction = defineAction({
  name: 'admin.roles.create',
  permission: 'roles.manage',
  schema: createRoleSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    try {
      const role = await db.role.create({
        data: {
          storeId: staff.storeId,
          name: input.name,
          description: input.description,
          maxDiscountPct: input.maxDiscountPct,
          isSystem: false,
        },
      });
      revalidatePath('/admin/roles');
      revalidatePath('/admin/staff');
      return { id: role.id, name: role.name };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(`Role "${input.name}" already exists`);
      }
      throw err;
    }
  },
});

const updateRolePermissionsSchema = z.object({
  roleId: z.string().min(1),
  permissionIds: z.array(z.string().min(1)),
  maxDiscountPct: z.number().int().min(0).max(100).optional(),
});

export const updateRolePermissionsAction = defineAction({
  name: 'admin.roles.updatePermissions',
  permission: 'roles.manage',
  schema: updateRolePermissionsSchema,
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const role = await db.role.findFirst({
      where: { id: input.roleId, storeId: staff.storeId },
    });
    if (!role) throw new NotFoundError('Role not found');

    // Guard rail 1: Cannot edit system Super Admin role
    if (role.isSystem) {
      throw new ForbiddenError('The system Super Admin role is locked and cannot be modified');
    }

    // Guard rail 2: Cannot edit own role
    if (role.id === staff.roleId) {
      throw new ForbiddenError('You cannot modify permissions on your own assigned role');
    }

    if (typeof input.maxDiscountPct === 'number') {
      await db.role.update({
        where: { id: role.id },
        data: { maxDiscountPct: input.maxDiscountPct },
      });
    }

    await db.rolePermission.deleteMany({ where: { roleId: role.id } });

    const uniquePermIds = Array.from(new Set(input.permissionIds));
    if (uniquePermIds.length > 0) {
      await db.rolePermission.createMany({
        data: uniquePermIds.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
      });
    }

    // Immediately invalidate sessions for all staff assigned to this role
    const bumped = await db.staffUser.updateMany({
      where: { storeId: staff.storeId, roleId: role.id },
      data: { sessionVersion: { increment: 1 } },
    });

    revalidatePath('/admin/roles');
    revalidatePath('/admin/staff');
    return { roleId: role.id, permissionCount: uniquePermIds.length, affectedStaff: bumped.count };
  },
});

const createStaffUserSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  pin: z
    .string()
    .trim()
    .regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits')
    .optional()
    .or(z.literal('')),
  roleId: z.string().min(1, 'Select a role'),
});

export const createStaffUserAction = defineAction({
  name: 'admin.staff.create',
  permission: 'staff.manage',
  schema: createStaffUserSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const role = await db.role.findFirst({
      where: { id: input.roleId, storeId: staff.storeId },
    });
    if (!role) throw new NotFoundError('Role not found');
    if (role.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only Super Admin can assign the Super Admin role');
    }

    const passwordHash = await hashSecret(input.password);
    const pinHash = input.pin ? await hashSecret(input.pin) : null;

    try {
      const created = await db.staffUser.create({
        data: {
          storeId: staff.storeId,
          name: input.name,
          email: input.email.toLowerCase(),
          passwordHash,
          pinHash,
          roleId: role.id,
          active: true,
        },
      });
      revalidatePath('/admin/staff');
      return { id: created.id, email: created.email };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('A staff member with that email already exists');
      }
      throw err;
    }
  },
});

export const toggleStaffActiveAction = defineAction({
  name: 'admin.staff.toggleActive',
  permission: 'staff.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    if (input.id === staff.id) {
      throw new ForbiddenError('You cannot disable your own staff account');
    }

    const target = await db.staffUser.findFirst({
      where: { id: input.id, storeId: staff.storeId },
      include: { role: true },
    });
    if (!target) throw new NotFoundError('Staff member not found');
    if (target.role.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only Super Admin can modify a Super Admin account');
    }

    const updated = await db.staffUser.update({
      where: { id: target.id },
      data: {
        active: !target.active,
        sessionVersion: { increment: 1 },
      },
    });

    revalidatePath('/admin/staff');
    return { id: updated.id, active: updated.active };
  },
});

// ============================================================
// CMS & SETTINGS ACTIONS
// ============================================================

const saveAnnouncementSchema = z.object({
  id: z.string().optional(),
  text: z.string().trim().min(2, 'Announcement text is required').max(300),
  linkHref: z.string().trim().max(200).optional().default(''),
  active: z.boolean().default(true),
});

export const saveAnnouncementAction = defineAction({
  name: 'admin.cms.saveAnnouncement',
  permission: 'cms.manage',
  schema: saveAnnouncementSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    if (input.id) {
      const existing = await db.announcement.findFirst({
        where: { id: input.id, storeId: staff.storeId },
      });
      if (!existing) throw new NotFoundError('Announcement not found');

      const updated = await db.announcement.update({
        where: { id: existing.id },
        data: {
          text: input.text,
          linkHref: input.linkHref || null,
          active: input.active,
        },
      });
      safeRevalidateTag(CACHE_TAGS.cms);
      revalidatePath('/admin/cms');
      return { id: updated.id };
    }

    const created = await db.announcement.create({
      data: {
        storeId: staff.storeId,
        text: input.text,
        linkHref: input.linkHref || null,
        active: input.active,
      },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/cms');
    return { id: created.id };
  },
});

const updateStoreSettingsSchema = z.object({
  name: z.string().trim().min(1, 'Store name is required').max(120),
  abn: z.string().trim().max(32).default(''),
  phone: z.string().trim().max(40).default(''),
  email: z.string().trim().email('Invalid email').or(z.literal('')).default(''),
  address: z.string().trim().max(300).default(''),
  gstRatePct: z.number().int().min(0).max(30).default(10),
  gstRegistered: z.boolean().default(true),
  cardSurchargeBps: z.number().int().min(0).max(1000).default(0),
  holidaySurchargeBps: z.number().int().min(0).max(5000).default(0),
  soloMode: z.boolean().default(false),
  autoAcceptWeb: z.boolean().default(true),
  onlinePaused: z.boolean().default(false),
  pauseMessage: z.string().trim().max(500).optional().default(''),
  negativeStockPolicy: z.enum(['warn', 'block']).default('warn'),
});

export const updateStoreSettingsAction = defineAction({
  name: 'admin.settings.updateStore',
  permission: 'settings.manage',
  schema: updateStoreSettingsSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const updated = await db.store.update({
      where: { id: staff.storeId },
      data: {
        name: input.name,
        abn: input.abn,
        phone: input.phone,
        email: input.email,
        address: input.address,
        gstRatePct: input.gstRatePct,
        gstRegistered: input.gstRegistered,
        cardSurchargeBps: input.cardSurchargeBps,
        holidaySurchargeBps: input.holidaySurchargeBps,
        soloMode: input.soloMode,
        autoAcceptWeb: input.autoAcceptWeb,
        onlinePaused: input.onlinePaused,
        pauseMessage: input.pauseMessage || null,
        negativeStockPolicy: input.negativeStockPolicy,
      },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/settings');
    return { id: updated.id };
  },
});

const savePaymentSettingsSchema = z.object({
  adminPassword: z.string().min(1, 'Admin password is required to change payment settings'),
  stripePublishableKey: z.string().trim().max(300).optional().default(''),
  stripeSecretKey: z.string().trim().max(300).optional().default(''),
  stripeWebhookSecret: z.string().trim().max(300).optional().default(''),
  clearStripeSecretKey: z.boolean().optional().default(false),
  clearStripeWebhookSecret: z.boolean().optional().default(false),
  paypalClientId: z.string().trim().max(300).optional().default(''),
  paypalClientSecret: z.string().trim().max(300).optional().default(''),
  clearPayPalClientSecret: z.boolean().optional().default(false),
  paypalEnv: z.enum(['sandbox', 'live']).default('sandbox'),
  cardSurchargeBps: z.number().int().min(0).max(1000).optional(),
});

export const savePaymentSettingsAction = defineAction({
  name: 'admin.settings.savePaymentSettings',
  permission: 'settings.manage',
  schema: savePaymentSettingsSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const staffRecord = await db.staffUser.findUnique({
      where: { id: staff.id },
      select: { id: true, passwordHash: true, active: true },
    });
    if (!staffRecord || !staffRecord.active) {
      throw new UnauthorizedError('Admin account is not active');
    }

    const passwordValid = await verifySecret(input.adminPassword, staffRecord.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedError(
        'Incorrect admin password. Payment settings were not modified.'
      );
    }

    if (input.stripePublishableKey) {
      await upsertPaymentSecret(
        staff.storeId,
        PAYMENT_SECRET_KEYS.STRIPE_PUBLISHABLE_KEY,
        input.stripePublishableKey
      );
    }

    if (input.clearStripeSecretKey) {
      await deletePaymentSecret(staff.storeId, PAYMENT_SECRET_KEYS.STRIPE_SECRET_KEY);
    } else if (input.stripeSecretKey) {
      await upsertPaymentSecret(
        staff.storeId,
        PAYMENT_SECRET_KEYS.STRIPE_SECRET_KEY,
        input.stripeSecretKey
      );
    }

    if (input.clearStripeWebhookSecret) {
      await deletePaymentSecret(staff.storeId, PAYMENT_SECRET_KEYS.STRIPE_WEBHOOK_SECRET);
    } else if (input.stripeWebhookSecret) {
      await upsertPaymentSecret(
        staff.storeId,
        PAYMENT_SECRET_KEYS.STRIPE_WEBHOOK_SECRET,
        input.stripeWebhookSecret
      );
    }

    if (input.paypalClientId) {
      await upsertPaymentSecret(
        staff.storeId,
        PAYMENT_SECRET_KEYS.PAYPAL_CLIENT_ID,
        input.paypalClientId
      );
    }

    if (input.clearPayPalClientSecret) {
      await deletePaymentSecret(staff.storeId, PAYMENT_SECRET_KEYS.PAYPAL_CLIENT_SECRET);
    } else if (input.paypalClientSecret) {
      await upsertPaymentSecret(
        staff.storeId,
        PAYMENT_SECRET_KEYS.PAYPAL_CLIENT_SECRET,
        input.paypalClientSecret
      );
    }

    await upsertPaymentSecret(staff.storeId, PAYMENT_SECRET_KEYS.PAYPAL_ENV, input.paypalEnv);

    if (typeof input.cardSurchargeBps === 'number') {
      await db.store.update({
        where: { id: staff.storeId },
        data: { cardSurchargeBps: input.cardSurchargeBps },
      });
    }

    safeRevalidateTag(CACHE_TAGS.settings);
    revalidatePath('/admin/settings');
    revalidatePath('/checkout');
    return { saved: true };
  },
});

const updateFeatureConfigSchema = z.object({
  inventoryTrackingEnabled: z.boolean().optional(),
  checkoutPromoPopup: z
    .object({
      enabled: z.boolean(),
      badgeText: z.string().trim().min(1).max(60),
      title: z.string().trim().min(1).max(140),
      subtitle: z.string().trim().max(400),
      ctaLabel: z.string().trim().min(1).max(80),
      discountType: z.enum(['NONE', 'PERCENT', 'FIXED']),
      discountValue: z.number().int().min(0).max(100000),
      minSpendCents: z.number().int().min(0).max(10000000),
      couponCode: z.string().trim().max(40).default(''),
    })
    .optional(),
  siteFormat: z
    .object({
      showGstNote: z.boolean(),
      showHalalBadge: z.boolean(),
      showSpicyBadges: z.boolean(),
      timeFormat: z.enum(['12h', '24h']),
      heroEyebrow: z.string().trim().min(1).max(140),
      menuLayout: z.enum(['grid', 'compact']),
    })
    .optional(),
  freeDelivery: z
    .object({
      enabled: z.boolean(),
      thresholdCents: z.number().int().min(0).max(1000000),
      bannerLine: z.string().trim().min(1).max(240),
      unlockedLine: z.string().trim().min(1).max(240),
    })
    .optional(),
});

export const updateFeatureConfigAction = defineAction({
  name: 'admin.settings.updateFeatureConfig',
  permission: 'settings.manage',
  schema: updateFeatureConfigSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { id: true, brandingJson: true },
    });

    if (
      input.checkoutPromoPopup &&
      input.checkoutPromoPopup.discountType === 'PERCENT' &&
      input.checkoutPromoPopup.discountValue > 90
    ) {
      throw new ValidationError('Percentage discount cannot exceed 90%');
    }

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      ...(typeof input.inventoryTrackingEnabled === 'boolean'
        ? { inventoryTrackingEnabled: input.inventoryTrackingEnabled }
        : {}),
      ...(input.checkoutPromoPopup ? { checkoutPromoPopup: input.checkoutPromoPopup } : {}),
      ...(input.siteFormat ? { siteFormat: input.siteFormat } : {}),
      ...(input.freeDelivery ? { freeDelivery: input.freeDelivery } : {}),
    });

    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.menu);
    safeRevalidateTag(CACHE_TAGS.cms);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin', 'layout');
    revalidatePath('/admin/settings');
    revalidatePath('/admin/catalog');
    revalidatePath('/admin/inventory');
    revalidatePath('/');
    revalidatePath('/menu');
    revalidatePath('/checkout');

    return { saved: true };
  },
});

const optionalIsoStringSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || !Number.isNaN(new Date(val).getTime()), {
    message: 'Invalid date/time value',
  })
  .transform((val) => (val ? new Date(val).toISOString() : null));

const orderingToggleRuleSchema = z.object({
  disabled: z.boolean(),
  resumeAt: optionalIsoStringSchema,
  message: z.string().trim().max(500).optional().default(''),
});

const preOrderLowerLimitSchema = z.object({
  enabled: z.boolean(),
  minDateTime: optionalIsoStringSchema,
  autoDisableAt: optionalIsoStringSchema,
  message: z.string().trim().max(500).optional().default(''),
});

const updateOnlineOrderingControlSchema = z.object({
  allOnline: orderingToggleRuleSchema,
  delivery: orderingToggleRuleSchema,
  pickup: orderingToggleRuleSchema,
  asap: orderingToggleRuleSchema,
  preOrder: orderingToggleRuleSchema,
  preOrderMinLimit: preOrderLowerLimitSchema,
  clearLegacyTillPause: z.boolean().optional().default(false),
});

export const updateOnlineOrderingControlAction = defineAction({
  name: 'admin.settings.updateOnlineOrderingControl',
  permission: 'settings.manage',
  schema: updateOnlineOrderingControlSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    if (input.preOrderMinLimit.enabled && !input.preOrderMinLimit.minDateTime) {
      throw new ValidationError('Please choose the earliest pre-order date and time.');
    }

    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { id: true, brandingJson: true },
    });

    const normalizeRule = (rule: { disabled: boolean; resumeAt: string | null; message: string }) =>
      rule.disabled
        ? {
            disabled: true,
            resumeAt: rule.resumeAt,
            message: rule.message,
          }
        : {
            disabled: false,
            resumeAt: null,
            message: '',
          };

    const nextControl: OnlineOrderingControlConfig = {
      allOnline: normalizeRule(input.allOnline),
      delivery: normalizeRule(input.delivery),
      pickup: normalizeRule(input.pickup),
      asap: normalizeRule(input.asap),
      preOrder: normalizeRule(input.preOrder),
      preOrderMinLimit: input.preOrderMinLimit.enabled
        ? {
            enabled: true,
            minDateTime: input.preOrderMinLimit.minDateTime,
            autoDisableAt: input.preOrderMinLimit.autoDisableAt,
            message: input.preOrderMinLimit.message,
          }
        : {
            enabled: false,
            minDateTime: null,
            autoDisableAt: null,
            message: '',
          },
      updatedAt: new Date().toISOString(),
      updatedBy: staff.name,
    };

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      onlineOrderingControl: nextControl,
    });

    await db.store.update({
      where: { id: staff.storeId },
      data: {
        brandingJson: nextBranding as unknown as Prisma.InputJsonValue,
        ...(input.clearLegacyTillPause
          ? { onlinePaused: false, pauseMessage: null, pauseResumeAt: null }
          : {}),
      },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    revalidatePath('/admin/online-ordering');
    revalidatePath('/admin/settings');
    revalidatePath('/checkout');
    revalidatePath('/till');

    if (input.clearLegacyTillPause) {
      await publishRealtime(`store:${staff.storeId}:till`, 'store.updated', {});
    }

    return { saved: true, control: nextControl };
  },
});

const upsertHomepagePromotionSchema = z.object({
  id: z.string().trim().max(80).optional(),
  enabled: z.boolean().default(true),
  title: z.string().trim().min(1, 'Promotion title is required').max(140),
  subtitle: z.string().trim().max(320).optional().default(''),
  badgeText: z.string().trim().max(40).optional().default('FLASH PROMO'),
  imageUrl: z.string().trim().max(500).optional().default(''),
  variantId: z.string().trim().min(1, 'Select a menu item / variant'),
  promoPriceCents: z.number().int().min(0).max(1000000),
  quantity: z.number().int().min(1).max(20).default(1),
  startsAt: optionalIsoStringSchema,
  endsAt: optionalIsoStringSchema,
});

export const upsertHomepagePromotionAction = defineAction({
  name: 'admin.deals.upsertHomepagePromotion',
  permission: 'deals.manage',
  schema: upsertHomepagePromotionSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    if (input.startsAt && input.endsAt) {
      if (new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
        throw new ValidationError('Promotion end date & time must be after the start date & time.');
      }
    }

    const variant = await db.variant.findFirst({
      where: {
        id: input.variantId,
        active: true,
        product: { storeId: staff.storeId, active: true },
      },
      include: { product: { select: { name: true, imageUrl: true } } },
    });
    if (!variant) {
      throw new NotFoundError('Selected menu item variant was not found.');
    }

    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { id: true, brandingJson: true },
    });
    const current = parseStoreFeatureConfig(store.brandingJson).homepagePromotions;
    const nowIso = new Date().toISOString();

    let savedItem: HomepagePromotionItem;
    let nextList: HomepagePromotionItem[];

    if (input.id) {
      const existing = current.find((p) => p.id === input.id);
      if (!existing) throw new NotFoundError('Promotion not found.');
      savedItem = {
        ...existing,
        enabled: input.enabled,
        title: input.title,
        subtitle: input.subtitle,
        badgeText: input.badgeText || 'FLASH PROMO',
        imageUrl: input.imageUrl || variant.product.imageUrl || '/images/hero-grill.jpg',
        variantId: variant.id,
        promoPriceCents: input.promoPriceCents,
        quantity: input.quantity,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        updatedAt: nowIso,
      };
      nextList = current.map((p) => (p.id === existing.id ? savedItem : p));
    } else {
      savedItem = {
        id: `promo_${crypto.randomBytes(6).toString('hex')}`,
        enabled: input.enabled,
        title: input.title,
        subtitle: input.subtitle,
        badgeText: input.badgeText || 'FLASH PROMO',
        imageUrl: input.imageUrl || variant.product.imageUrl || '/images/hero-grill.jpg',
        variantId: variant.id,
        promoPriceCents: input.promoPriceCents,
        quantity: input.quantity,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        sortOrder: current.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextList = [...current, savedItem];
    }

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      homepagePromotions: nextList,
    });
    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    revalidatePath('/deals');
    return { promotion: savedItem, promotions: nextList };
  },
});

export const toggleHomepagePromotionAction = defineAction({
  name: 'admin.deals.toggleHomepagePromotion',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { id: true, brandingJson: true },
    });
    const current = parseStoreFeatureConfig(store.brandingJson).homepagePromotions;
    const existing = current.find((p) => p.id === input.id);
    if (!existing) throw new NotFoundError('Promotion not found.');

    const nowIso = new Date().toISOString();
    const updated: HomepagePromotionItem = {
      ...existing,
      enabled: !existing.enabled,
      updatedAt: nowIso,
    };
    const nextList = current.map((p) => (p.id === existing.id ? updated : p));

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      homepagePromotions: nextList,
    });
    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    return { promotion: updated, promotions: nextList };
  },
});

export const deleteHomepagePromotionAction = defineAction({
  name: 'admin.deals.deleteHomepagePromotion',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { id: true, brandingJson: true },
    });
    const current = parseStoreFeatureConfig(store.brandingJson).homepagePromotions;
    const nextList = current
      .filter((p) => p.id !== input.id)
      .map((p, idx) => ({ ...p, sortOrder: idx }));

    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      homepagePromotions: nextList,
    });
    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as unknown as Prisma.InputJsonValue },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/');
    return { deletedId: input.id, promotions: nextList };
  },
});

const createDeliveryZoneSchema = z.object({
  name: z.string().trim().min(1, 'Zone name is required').max(80),
  postcodes: z.string().trim().min(4, 'Enter comma-separated AU postcodes').max(500),
  feeCents: z.number().int().min(0),
  minOrderCents: z.number().int().min(0),
  travelMinutes: z.number().int().min(5).max(180).default(20),
});

export const createDeliveryZoneAction = defineAction({
  name: 'admin.settings.createDeliveryZone',
  permission: 'settings.manage',
  schema: createDeliveryZoneSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const zone = await db.deliveryZone.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        postcodes: input.postcodes.replace(/\s+/g, ''),
        feeCents: input.feeCents,
        minOrderCents: input.minOrderCents,
        travelMinutes: input.travelMinutes,
        active: true,
      },
    });

    safeRevalidateTag(CACHE_TAGS.settings);
    revalidatePath('/admin/settings');
    return { id: zone.id, name: zone.name };
  },
});

const openingHourRowSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24-hour format'),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24-hour format'),
  isClosed: z.boolean(),
});

const updateOpeningHoursSchema = z.object({
  hours: z
    .array(openingHourRowSchema)
    .length(7, 'All 7 days of the week must be provided')
    .refine(
      (rows) => new Set(rows.map((r) => r.dayOfWeek)).size === 7,
      'Each day of the week (0–6) must appear exactly once'
    ),
});

export const updateOpeningHoursAction = defineAction({
  name: 'admin.settings.updateOpeningHours',
  permission: 'settings.manage',
  schema: updateOpeningHoursSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);

    const saved = [];
    for (const row of input.hours) {
      const upserted = await db.openingHours.upsert({
        where: {
          storeId_dayOfWeek: {
            storeId: staff.storeId,
            dayOfWeek: row.dayOfWeek,
          },
        },
        create: {
          storeId: staff.storeId,
          dayOfWeek: row.dayOfWeek,
          openTime: row.openTime,
          closeTime: row.closeTime,
          isClosed: row.isClosed,
        },
        update: {
          openTime: row.openTime,
          closeTime: row.closeTime,
          isClosed: row.isClosed,
        },
      });
      saved.push({
        dayOfWeek: upserted.dayOfWeek,
        openTime: upserted.openTime,
        closeTime: upserted.closeTime,
        isClosed: upserted.isClosed,
      });
    }
    saved.sort((a, b) => a.dayOfWeek - b.dayOfWeek);

    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/settings');
    revalidatePath('/');
    revalidatePath('/contact');
    revalidatePath('/menu');
    revalidatePath('/checkout');

    return { saved: true, openingHours: saved };
  },
});

// ============================================================
// FULL EDIT ACTIONS (CATEGORIES, PRODUCTS, VARIANTS, INGREDIENTS,
// CMS HEADER/FOOTER NAV, HERO IMAGE, STAFF CREDENTIALS, BILLING)
// ============================================================

export const updateCategoryAction = defineAction({
  name: 'admin.catalog.updateCategory',
  permission: 'catalog.manage',
  schema: z.object({
    categoryId: z.string().min(1),
    name: z.string().trim().min(1, 'Category name is required').max(80),
    description: z.string().trim().max(300).optional().default(''),
    imageUrl: z.string().trim().max(500).optional().nullable(),
    defaultStationId: z.string().optional().nullable(),
    showInMenu: z.boolean().default(true),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const cat = await db.category.findFirst({
      where: { id: input.categoryId, storeId: staff.storeId },
    });
    if (!cat) throw new NotFoundError('Category not found');

    const nextDefaultStationId = input.defaultStationId || null;
    const updated = await db.category.update({
      where: { id: cat.id },
      data: {
        name: input.name,
        description: input.description,
        imageUrl: input.imageUrl || null,
        defaultStationId: nextDefaultStationId,
        showInMenu: input.showInMenu,
      },
    });

    if (nextDefaultStationId !== cat.defaultStationId) {
      await db.variant.updateMany({
        where: { product: { categoryId: cat.id, storeId: staff.storeId } },
        data: { stationId: null },
      });
    }

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, name: updated.name };
  },
});

export const updateProductAction = defineAction({
  name: 'admin.catalog.updateProduct',
  permission: 'catalog.manage',
  schema: z.object({
    productId: z.string().min(1),
    name: z.string().trim().min(1, 'Product name is required').max(120),
    description: z.string().trim().max(1000).optional().default(''),
    imageUrl: z.string().trim().max(500).optional().nullable(),
    categoryId: z.string().min(1),
    stationId: z.string().optional().nullable(),
    spicyLevel: z.number().int().min(0).max(3).default(0),
    isBestSeller: z.boolean().default(false),
    isMultiVariant: z.boolean().optional(),
    pricingMode: z.enum(['UNIT', 'PER_PERSON']).optional(),
    minQuantity: z.number().int().min(1).max(50).optional(),
    baseGroupSize: z.number().int().min(1).max(50).optional(),
    active: z.boolean().default(true),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const prod = await db.product.findFirst({
      where: { id: input.productId, storeId: staff.storeId },
    });
    if (!prod) throw new NotFoundError('Product not found');

    const safeMinQty = input.minQuantity ?? prod.minQuantity;
    const safeBaseGroup = input.baseGroupSize ?? prod.baseGroupSize;
    const hasStationUpdate = input.stationId !== undefined;
    const nextStationId = hasStationUpdate ? input.stationId || null : undefined;

    const updated = await db.product.update({
      where: { id: prod.id },
      data: {
        name: input.name,
        description: input.description,
        imageUrl: input.imageUrl || null,
        categoryId: input.categoryId,
        ...(hasStationUpdate ? { stationId: nextStationId } : {}),
        spicyLevel: input.spicyLevel,
        isBestSeller: input.isBestSeller,
        ...(input.isMultiVariant !== undefined ? { isMultiVariant: input.isMultiVariant } : {}),
        ...(input.pricingMode !== undefined ? { pricingMode: input.pricingMode } : {}),
        ...(input.minQuantity !== undefined ? { minQuantity: safeMinQty } : {}),
        ...(input.baseGroupSize !== undefined ? { baseGroupSize: safeBaseGroup } : {}),
        active: input.active,
      },
    });

    if (hasStationUpdate || input.categoryId !== prod.categoryId) {
      await db.variant.updateMany({
        where: { productId: prod.id },
        data: { stationId: null },
      });
    }

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, name: updated.name, active: updated.active };
  },
});

export const updateVariantAction = defineAction({
  name: 'admin.catalog.updateVariant',
  permission: 'catalog.manage',
  schema: z.object({
    variantId: z.string().min(1),
    name: z.string().trim().min(1, 'Variant name is required').max(80),
    sku: z.string().trim().min(1, 'SKU is required').max(60),
    priceCents: z.number().int().min(0, 'Price must be non-negative'),
    prepMinutes: z.number().int().min(1).max(120).default(8),
    active: z.boolean(),
    soldOut: z.boolean(),
    comingSoon: z.boolean(),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const v = await db.variant.findFirst({
      where: { id: input.variantId, product: { storeId: staff.storeId } },
    });
    if (!v) throw new NotFoundError('Variant not found');

    // Business rule: toggling Coming Soon ON automatically sets active = false (disabled)
    const normalized = normalizeVariantFlags({
      active: input.active,
      soldOut: input.soldOut,
      comingSoon: input.comingSoon,
    });

    const updated = await db.variant.update({
      where: { id: v.id },
      data: {
        name: input.name,
        sku: input.sku,
        priceCents: input.priceCents,
        prepMinutes: input.prepMinutes,
        active: normalized.active,
        soldOut: normalized.soldOut,
        comingSoon: normalized.comingSoon,
      },
    });
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    return { id: updated.id, active: updated.active, comingSoon: updated.comingSoon };
  },
});

export const updateInventoryItemAction = defineAction({
  name: 'admin.inventory.updateItem',
  permission: 'inventory.adjust',
  schema: z.object({
    inventoryItemId: z.string().min(1),
    name: z.string().trim().min(1, 'Ingredient name is required').max(100),
    code: z.string().trim().min(1, 'Code is required').max(40),
    description: z.string().trim().max(300).optional().default(''),
    imageUrl: z.string().trim().max(500).optional().nullable(),
    minThreshold: z.number().min(0),
    costPerUnitCents: z.number().int().min(0),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const item = await db.inventoryItem.findFirst({
      where: { id: input.inventoryItemId, storeId: staff.storeId },
    });
    if (!item) throw new NotFoundError('Ingredient not found');

    const updated = await db.inventoryItem.update({
      where: { id: item.id },
      data: {
        name: input.name,
        code: input.code,
        description: input.description,
        imageUrl: input.imageUrl || null,
        minThreshold: new Prisma.Decimal(input.minThreshold),
        costPerUnitCents: input.costPerUnitCents,
      },
    });
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/inventory');
    return { id: updated.id, name: updated.name };
  },
});

export const saveCmsNavItemAction = defineAction({
  name: 'admin.cms.saveNavItem',
  permission: 'cms.manage',
  schema: z.object({
    id: z.string().optional(),
    location: z.enum(['HEADER', 'FOOTER']),
    label: z.string().trim().min(1, 'Label is required').max(60),
    href: z.string().trim().min(1, 'Link URL is required').max(200),
    sortOrder: z.number().int().min(0).default(0),
    visible: z.boolean().default(true),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    if (input.id) {
      const existing = await db.cmsNavItem.findFirst({
        where: { id: input.id, storeId: staff.storeId },
      });
      if (!existing) throw new NotFoundError('Navigation item not found');
      const updated = await db.cmsNavItem.update({
        where: { id: existing.id },
        data: {
          location: input.location,
          label: input.label,
          href: input.href,
          sortOrder: input.sortOrder,
          visible: input.visible,
        },
      });
      safeRevalidateTag(CACHE_TAGS.cms);
      revalidatePath('/admin/cms');
      return { id: updated.id };
    }

    const created = await db.cmsNavItem.create({
      data: {
        storeId: staff.storeId,
        location: input.location,
        label: input.label,
        href: input.href,
        sortOrder: input.sortOrder,
        visible: input.visible,
      },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/cms');
    return { id: created.id };
  },
});

export const deleteCmsNavItemAction = defineAction({
  name: 'admin.cms.deleteNavItem',
  permission: 'cms.manage',
  schema: z.object({ id: z.string().min(1) }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.cmsNavItem.deleteMany({
      where: { id: input.id, storeId: staff.storeId },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    revalidatePath('/admin/cms');
    return { deleted: true };
  },
});

export const updateHeroImageAction = defineAction({
  name: 'admin.cms.updateHeroImage',
  permission: 'cms.manage',
  schema: z.object({
    heroImageUrl: z.string().trim().min(1, 'Hero image URL is required').max(500),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    await db.store.update({
      where: { id: staff.storeId },
      data: { heroImageUrl: input.heroImageUrl },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    safeRevalidateTag(CACHE_TAGS.settings);
    revalidatePath('/admin/cms');
    revalidatePath('/');
    return { heroImageUrl: input.heroImageUrl };
  },
});

export const savePopularCategoriesAction = defineAction({
  name: 'admin.cms.savePopularCategories',
  permission: 'cms.manage',
  schema: z.object({
    cards: z
      .array(
        z.object({
          label: z.string().trim().min(1, 'Label is required').max(60),
          href: z.string().trim().min(1, 'Link is required').max(240),
          imageUrl: z.string().trim().min(1, 'Image is required').max(500),
          categorySlug: z.string().trim().max(120).optional().default(''),
        })
      )
      .min(1)
      .max(6),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const store = await db.store.findUniqueOrThrow({
      where: { id: staff.storeId },
      select: { brandingJson: true },
    });
    const nextBranding = mergeStoreFeatureConfig(store.brandingJson, {
      popularCategories: input.cards,
    });
    await db.store.update({
      where: { id: staff.storeId },
      data: { brandingJson: nextBranding as Prisma.InputJsonValue },
    });
    safeRevalidateTag(CACHE_TAGS.cms);
    safeRevalidateTag(CACHE_TAGS.settings);
    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/cms');
    revalidatePath('/');
    return { count: input.cards.length };
  },
});

export const updateStaffCredentialsAction = defineAction({
  name: 'admin.staff.updateCredentials',
  permission: 'staff.manage',
  schema: z.object({
    staffUserId: z.string().min(1),
    name: z.string().trim().min(2, 'Name is required').max(100),
    email: z.string().trim().email('Enter a valid email address'),
    roleId: z.string().min(1),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').optional().or(z.literal('')),
    newPin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits').optional().or(z.literal('')),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const target = await db.staffUser.findFirst({
      where: { id: input.staffUserId, storeId: staff.storeId },
      include: { role: true },
    });
    if (!target) throw new NotFoundError('Staff member not found');
    if (target.role.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only the Super Admin (Owner) can modify a Super Admin account');
    }

    const targetRole = await db.role.findFirst({
      where: { id: input.roleId, storeId: staff.storeId },
    });
    if (!targetRole) throw new NotFoundError('Role not found');
    if (targetRole.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only a Super Admin can assign the Super Admin role');
    }

    const passwordHash = input.newPassword ? await hashSecret(input.newPassword) : undefined;
    const pinHash = input.newPin ? await hashSecret(input.newPin) : undefined;

    await db.staffUser.update({
      where: { id: target.id },
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        roleId: targetRole.id,
        ...(passwordHash ? { passwordHash } : {}),
        ...(pinHash ? { pinHash, pinFailedCount: 0, pinLockedUntil: null } : {}),
        sessionVersion: { increment: 1 },
      },
    });

    invalidateStaffSessionCache();
    revalidatePath('/admin/staff');
    return { id: target.id };
  },
});

export const saveReceiptTemplateAction = defineAction({
  name: 'admin.billing.saveTemplate',
  permission: 'billing.manage',
  schema: z.object({
    headerText: z.string().trim().min(2, 'Header text is required').max(160),
    footerText: z.string().trim().min(2, 'Footer text is required').max(400),
    showAbn: z.boolean().default(true),
    showGstLine: z.boolean().default(true),
    slipDesign: z
      .object({
        paperWidthMm: z.enum(['58', '80']).default('80'),
        fontSize: z.enum(['compact', 'standard', 'large']).default('standard'),
        customSubheader: z.string().trim().max(140).default(''),
        showLogo: z.boolean().default(true),
        showCustomerDetails: z.boolean().default(true),
        showItemModifiers: z.boolean().default(true),
        showOrderNotes: z.boolean().default(true),
        showKitchenCopyOption: z.boolean().default(true),
        autoCutEscPos: z.boolean().default(true),
      })
      .optional(),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const latest = await db.receiptTemplate.findFirst({
      where: { storeId: staff.storeId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });

    await db.receiptTemplate.updateMany({
      where: { storeId: staff.storeId, active: true },
      data: { active: false },
    });

    const created = await db.receiptTemplate.create({
      data: {
        storeId: staff.storeId,
        version: (latest?.version ?? 0) + 1,
        headerText: input.headerText,
        footerText: input.footerText,
        showAbn: input.showAbn,
        showGstLine: input.showGstLine,
        active: true,
      },
    });

    if (input.slipDesign) {
      const storeRow = await db.store.findUniqueOrThrow({
        where: { id: staff.storeId },
        select: { brandingJson: true },
      });
      const merged = mergeStoreFeatureConfig(storeRow.brandingJson, {
        slipDesign: input.slipDesign,
      });
      await db.store.update({
        where: { id: staff.storeId },
        data: { brandingJson: merged as unknown as Prisma.InputJsonValue },
      });
    }

    safeRevalidateTag(CACHE_TAGS.settings);
    revalidatePath('/admin/billing');
    return { id: created.id, version: created.version };
  },
});

// ============================================================
// DYNAMIC MODIFIERS, EXTRAS & BANQUET CHOICE ASSIGNMENT ACTIONS
// ============================================================

export const createModifierGroupAction = defineAction({
  name: 'admin.catalog.createModifierGroup',
  permission: 'catalog.manage',
  schema: z.object({
    name: z.string().trim().min(1, 'Group name is required').max(100),
    minSelect: z.number().int().min(0).max(50).default(0),
    maxSelect: z.number().int().min(1).max(50).default(1),
    freeSelectCount: z.number().int().min(0).max(50).default(0),
    extraOptionPriceCents: z.number().int().min(0).max(10000).default(0),
    required: z.boolean().default(false),
    allowDuplicates: z.boolean().default(false),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    if (input.maxSelect < input.minSelect) {
      throw new ValidationError('Max selections cannot be less than min selections');
    }
    const maxSort = await db.modifierGroup.aggregate({
      where: { storeId: staff.storeId },
      _max: { sortOrder: true },
    });

    const created = await db.modifierGroup.create({
      data: {
        storeId: staff.storeId,
        name: input.name,
        minSelect: input.minSelect,
        maxSelect: input.maxSelect,
        freeSelectCount: input.freeSelectCount,
        extraOptionPriceCents: input.extraOptionPriceCents,
        required: input.required,
        allowDuplicates: input.allowDuplicates,
        sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: created.id, name: created.name };
  },
});

export const updateModifierGroupAction = defineAction({
  name: 'admin.catalog.updateModifierGroup',
  permission: 'catalog.manage',
  schema: z.object({
    groupId: z.string().min(1),
    name: z.string().trim().min(1, 'Group name is required').max(100),
    minSelect: z.number().int().min(0).max(50),
    maxSelect: z.number().int().min(1).max(50),
    freeSelectCount: z.number().int().min(0).max(50).optional(),
    extraOptionPriceCents: z.number().int().min(0).max(10000).optional(),
    required: z.boolean(),
    allowDuplicates: z.boolean(),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    if (input.maxSelect < input.minSelect) {
      throw new ValidationError('Max selections cannot be less than min selections');
    }
    const existing = await db.modifierGroup.findFirst({
      where: { id: input.groupId, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Modifier group not found');

    const updated = await db.modifierGroup.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        minSelect: input.minSelect,
        maxSelect: input.maxSelect,
        ...(input.freeSelectCount !== undefined ? { freeSelectCount: input.freeSelectCount } : {}),
        ...(input.extraOptionPriceCents !== undefined
          ? { extraOptionPriceCents: input.extraOptionPriceCents }
          : {}),
        required: input.required,
        allowDuplicates: input.allowDuplicates,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: updated.id, name: updated.name };
  },
});

export const createModifierOptionAction = defineAction({
  name: 'admin.catalog.createModifierOption',
  permission: 'catalog.manage',
  schema: z.object({
    modifierGroupId: z.string().min(1),
    name: z.string().trim().min(1, 'Option name is required').max(100),
    priceDeltaCents: z.number().int().min(0).max(100000).default(0),
    isDefault: z.boolean().optional().default(false),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const group = await db.modifierGroup.findFirst({
      where: { id: input.modifierGroupId, storeId: staff.storeId },
      include: { _count: { select: { options: true } } },
    });
    if (!group) throw new NotFoundError('Modifier group not found');

    const created = await db.modifierOption.create({
      data: {
        modifierGroupId: group.id,
        name: input.name,
        priceDeltaCents: input.priceDeltaCents,
        isDefault: input.isDefault,
        active: true,
        soldOut: false,
        sortOrder: group._count.options,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: created.id, name: created.name, priceDeltaCents: created.priceDeltaCents };
  },
});

export const updateModifierOptionAction = defineAction({
  name: 'admin.catalog.updateModifierOption',
  permission: 'catalog.manage',
  schema: z.object({
    optionId: z.string().min(1),
    name: z.string().trim().min(1, 'Option name is required').max(100),
    priceDeltaCents: z.number().int().min(0).max(100000),
    isDefault: z.boolean(),
    soldOut: z.boolean(),
    active: z.boolean(),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.modifierOption.findFirst({
      where: { id: input.optionId, group: { storeId: staff.storeId } },
    });
    if (!existing) throw new NotFoundError('Modifier option not found');

    const updated = await db.modifierOption.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        priceDeltaCents: input.priceDeltaCents,
        isDefault: input.isDefault,
        soldOut: input.soldOut,
        active: input.active,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: updated.id, name: updated.name, active: updated.active };
  },
});

export const toggleModifierOptionActiveAction = defineAction({
  name: 'admin.catalog.toggleModifierOptionActive',
  permission: 'catalog.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.modifierOption.findFirst({
      where: { id: input.id, group: { storeId: staff.storeId } },
    });
    if (!existing) throw new NotFoundError('Modifier option not found');

    const updated = await db.modifierOption.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: updated.id, name: updated.name, active: updated.active };
  },
});

export const setProductModifierGroupsAction = defineAction({
  name: 'admin.catalog.setProductModifierGroups',
  permission: 'catalog.manage',
  schema: z.object({
    productId: z.string().min(1),
    groups: z.array(
      z.object({
        modifierGroupId: z.string().min(1),
        scaleWithGuests: z.boolean().default(false),
      })
    ),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const product = await db.product.findFirst({
      where: { id: input.productId, storeId: staff.storeId },
    });
    if (!product) throw new NotFoundError('Product not found');

    const groupIds = Array.from(new Set(input.groups.map((g) => g.modifierGroupId)));
    if (groupIds.length > 0) {
      const validGroups = await db.modifierGroup.findMany({
        where: { id: { in: groupIds }, storeId: staff.storeId },
        select: { id: true },
      });
      if (validGroups.length !== groupIds.length) {
        throw new ValidationError('One or more modifier groups do not belong to this store');
      }
    }

    await db.productModifierGroup.deleteMany({ where: { productId: product.id } });
    if (input.groups.length > 0) {
      await db.productModifierGroup.createMany({
        data: input.groups.map((g, idx) => ({
          productId: product.id,
          modifierGroupId: g.modifierGroupId,
          scaleWithGuests: g.scaleWithGuests,
          sortOrder: idx,
        })),
      });
    }

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return { id: product.id, name: product.name, linkedGroups: input.groups.length };
  },
});

export const assignModifierGroupToCategoryAction = defineAction({
  name: 'admin.catalog.assignModifierGroupToCategory',
  permission: 'catalog.manage',
  schema: z.object({
    categoryId: z.string().min(1),
    modifierGroupId: z.string().min(1),
    mode: z.enum(['attach', 'detach']),
    scaleWithGuests: z.boolean().optional().default(false),
  }),
  tx: true,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const [category, group] = await Promise.all([
      db.category.findFirst({ where: { id: input.categoryId, storeId: staff.storeId } }),
      db.modifierGroup.findFirst({ where: { id: input.modifierGroupId, storeId: staff.storeId } }),
    ]);
    if (!category) throw new NotFoundError('Category not found');
    if (!group) throw new NotFoundError('Modifier group not found');

    const products = await db.product.findMany({
      where: { categoryId: category.id, storeId: staff.storeId },
      select: { id: true },
    });

    if (input.mode === 'detach') {
      await db.productModifierGroup.deleteMany({
        where: {
          productId: { in: products.map((p) => p.id) },
          modifierGroupId: group.id,
        },
      });
    } else {
      for (const p of products) {
        await db.productModifierGroup.upsert({
          where: {
            productId_modifierGroupId: {
              productId: p.id,
              modifierGroupId: group.id,
            },
          },
          update: { scaleWithGuests: input.scaleWithGuests },
          create: {
            productId: p.id,
            modifierGroupId: group.id,
            scaleWithGuests: input.scaleWithGuests,
            sortOrder: group.sortOrder,
          },
        });
      }
    }

    safeRevalidateTag(CACHE_TAGS.menu);
    revalidatePath('/admin/catalog');
    revalidatePath('/menu');
    return {
      name: `${group.name} -> ${category.name} (${input.mode})`,
      affectedProducts: products.length,
    };
  },
});

// ============================================================
// PAIRED ITEM UPSELL RULES (e.g. Dip -> Add Bread for $5, Save $2)
// ============================================================

const upsellRuleSchema = z.object({
  title: z.string().trim().min(2, 'Offer headline is required').max(140),
  badgeText: z.string().trim().max(40).optional().default('SAVE $2'),
  triggerCategoryId: z.string().optional().nullable(),
  triggerProductId: z.string().optional().nullable(),
  offerVariantId: z.string().min(1, 'Select the discounted add-on item'),
  offerPriceCents: z.number().int().min(0).max(100000),
  active: z.boolean().optional().default(true),
});

export const createUpsellRuleAction = defineAction({
  name: 'admin.deals.createUpsellRule',
  permission: 'deals.manage',
  schema: upsellRuleSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const triggerCat = input.triggerCategoryId?.trim() || null;
    const triggerProd = input.triggerProductId?.trim() || null;
    if (!triggerCat && !triggerProd) {
      throw new ValidationError('Select either a trigger category or a trigger product');
    }

    const offerVariant = await db.variant.findFirst({
      where: { id: input.offerVariantId, product: { storeId: staff.storeId } },
    });
    if (!offerVariant) throw new NotFoundError('Offer add-on variant not found');

    const created = await db.productUpsellRule.create({
      data: {
        storeId: staff.storeId,
        title: input.title,
        badgeText: input.badgeText || 'SPECIAL OFFER',
        triggerCategoryId: triggerProd ? null : triggerCat,
        triggerProductId: triggerProd,
        offerVariantId: offerVariant.id,
        offerPriceCents: input.offerPriceCents,
        active: input.active,
      },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/menu');
    return { id: created.id, name: created.title };
  },
});

export const toggleUpsellRuleAction = defineAction({
  name: 'admin.deals.toggleUpsellRule',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.productUpsellRule.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Upsell rule not found');

    const updated = await db.productUpsellRule.update({
      where: { id: existing.id },
      data: { active: !existing.active },
    });

    safeRevalidateTag(CACHE_TAGS.menu);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/menu');
    return { id: updated.id, name: updated.title, active: updated.active };
  },
});

export const deleteUpsellRuleAction = defineAction({
  name: 'admin.deals.deleteUpsellRule',
  permission: 'deals.manage',
  schema: toggleIdSchema,
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const existing = await db.productUpsellRule.findFirst({
      where: { id: input.id, storeId: staff.storeId },
    });
    if (!existing) throw new NotFoundError('Upsell rule not found');

    await db.productUpsellRule.delete({ where: { id: existing.id } });

    safeRevalidateTag(CACHE_TAGS.menu);
    safeRevalidateTag(CACHE_TAGS.deals);
    revalidatePath('/admin/deals');
    revalidatePath('/menu');
    return { id: existing.id, name: existing.title, deleted: true };
  },
});

// ============================================================
// SECURITY AUDIT: PIN MANAGEMENT & DEVICE LOCKOUT UNLOCKS
// ============================================================

export const updateStaffPinAction = defineAction({
  name: 'admin.security.updatePin',
  permission: 'staff.manage',
  schema: z.object({
    staffUserId: z.string().min(1),
    pin: z.string().trim().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 numeric digits'),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const target = await db.staffUser.findFirst({
      where: { id: input.staffUserId, storeId: staff.storeId },
      include: { role: true },
    });
    if (!target) throw new NotFoundError('Account not found');

    if (target.role.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only the Super Admin (Owner) can change the Admin PIN.');
    }

    // Ensure PIN uniqueness across active staff in this store
    const othersWithPins = await db.staffUser.findMany({
      where: {
        storeId: staff.storeId,
        id: { not: target.id },
        active: true,
        pinHash: { not: null },
      },
      select: { id: true, name: true, pinHash: true },
    });
    for (const other of othersWithPins) {
      if (other.pinHash && (await verifySecret(input.pin, other.pinHash))) {
        throw new ConflictError('That PIN is already assigned to another staff member. Choose a unique PIN.');
      }
    }

    const pinHash = await hashSecret(input.pin);
    await db.staffUser.update({
      where: { id: target.id },
      data: {
        pinHash,
        pinFailedCount: 0,
        pinLockedUntil: null,
      },
    });

    revalidatePath('/admin/security-audit');
    revalidatePath('/admin/staff');
    return { id: target.id, name: target.name, email: target.email };
  },
});

export const clearStaffPinAction = defineAction({
  name: 'admin.security.clearPin',
  permission: 'staff.manage',
  schema: z.object({
    staffUserId: z.string().min(1),
  }),
  handler: async (input, { actor, db }) => {
    const staff = requireStaffActor(actor);
    const target = await db.staffUser.findFirst({
      where: { id: input.staffUserId, storeId: staff.storeId },
      include: { role: true },
    });
    if (!target) throw new NotFoundError('Account not found');

    if (target.role.isSystem && !staff.isSuperAdmin) {
      throw new ForbiddenError('Only the Super Admin (Owner) can remove the Admin PIN.');
    }

    await db.staffUser.update({
      where: { id: target.id },
      data: {
        pinHash: null,
        pinFailedCount: 0,
        pinLockedUntil: null,
      },
    });

    revalidatePath('/admin/security-audit');
    revalidatePath('/admin/staff');
    return { id: target.id, name: target.name, email: target.email, cleared: true };
  },
});

export const unlockDeviceLockoutAction = defineAction({
  name: 'admin.security.unlockDevice',
  permission: 'audit.view',
  schema: z.object({
    lockoutId: z.string().min(1),
  }),
  handler: async (input, { actor }) => {
    const staff = requireStaffActor(actor);
    if (!staff.isSuperAdmin) {
      throw new ForbiddenError('Only the Admin (Sole Owner) can unlock locked devices.');
    }

    const result = await unlockDeviceLockoutRecord(input.lockoutId, staff);
    revalidatePath('/admin/security-audit');
    revalidatePath('/admin/login');
    revalidatePath('/staff/login');
    return {
      id: result.id,
      name: `${result.ip} (${result.deviceLabel})`,
      ip: result.ip,
      deviceLabel: result.deviceLabel,
    };
  },
});
