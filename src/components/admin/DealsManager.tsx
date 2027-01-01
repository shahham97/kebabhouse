'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Tag, Ticket, Plus, Power, Star, Pencil, Save, X, Trash2, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import {
  createDealAction,
  updateDealAction,
  toggleDealAction,
  toggleDealFeaturedAction,
  createCouponAction,
  toggleCouponAction,
} from '@/modules/admin/actions';
import {
  inferEditableStepConfigs,
  type DealBuilderConfigMap,
  type DealBuilderStepConfig,
  type DealCatalogCategory,
} from '@/lib/deal-builder';
import { AdminImageUploadField } from './AdminImageUploadField';
import { formatAUD } from '@/lib/money';

const DEAL_IMAGE_PRESETS = [
  { label: 'Grill Feast', url: '/images/hero-grill.jpg' },
  { label: 'Kebab Roll', url: '/images/kebab-wrap.jpg' },
  { label: 'Snack Pack', url: '/images/hsp-box.jpg' },
  { label: 'Pizza / Pide', url: '/images/turkish-pizza.jpg' },
  { label: 'Grill Plate', url: '/images/grill-plate.jpg' },
];

interface DealsData {
  deals: Array<{
    id: string;
    name: string;
    description: string;
    imageUrl?: string | null;
    priceCents: number;
    badgeText: string;
    channels: string;
    active: boolean;
    isFeatured?: boolean;
    itemsSummary: string;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    kind: string;
    value: number;
    minSpendCents: number;
    maxUses: number | null;
    usedCount: number;
    firstOrderOnly: boolean;
    active: boolean;
  }>;
  loyaltyRule: {
    pointsPerDollar: number;
    redeemPointsBlock: number;
    redeemValueCents: number;
    active: boolean;
  } | null;
  dealBuilders?: DealBuilderConfigMap;
}

interface DealCategoryOption {
  id: string;
  name: string;
  slug?: string;
}

interface DealProductOption {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  categoryId: string;
  imageUrl?: string | null;
  spicyLevel?: number;
  isBestSeller?: boolean;
  tags?: string[];
  variants: Array<{ id: string; name: string; priceCents: number }>;
}

const LOCKED_SIZE_OPTIONS = [
  { value: '', label: 'None (show sizes)' },
  { value: 'Large', label: 'Large' },
  { value: 'Regular', label: 'Regular' },
  { value: 'Small', label: 'Small' },
  { value: 'Standard', label: 'Standard' },
  { value: '1.25L', label: '1.25L' },
  { value: '600ml', label: '600ml' },
  { value: '400ml', label: '400ml' },
  { value: '375ml', label: '375ml' },
];

function buildCatalogCategoriesForInference(
  categories: DealCategoryOption[],
  products: DealProductOption[]
): DealCatalogCategory[] {
  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug || cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    products: products
      .filter((p) => p.categoryId === cat.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug || p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: p.description || '',
        imageUrl: p.imageUrl ?? null,
        categoryId: p.categoryId,
        tags: p.tags ?? [],
        spicyLevel: p.spicyLevel ?? 0,
        isBestSeller: Boolean(p.isBestSeller),
        variants: p.variants.map((v) => ({ id: v.id, name: v.name, priceCents: v.priceCents, isOrderable: true })),
      })),
  }));
}

function DealBuilderStepsEditor({
  steps,
  onChange,
  categories,
  products,
  dealName,
  dealDescription,
}: {
  steps: DealBuilderStepConfig[];
  onChange: (next: DealBuilderStepConfig[]) => void;
  categories: DealCategoryOption[];
  products: DealProductOption[];
  dealName: string;
  dealDescription: string;
}) {
  const [expanded, setExpanded] = useState(steps.length > 0);

  function addStep() {
    setExpanded(true);
    const firstCat = categories[0];
    onChange([
      ...steps,
      {
        id: `step-${Date.now().toString(36)}-${steps.length + 1}`,
        title: `Step ${steps.length + 1}`,
        requiredQty: 1,
        sourceType: 'CATEGORY',
        categoryIds: firstCat ? [firstCat.id] : [],
        categorySlugs: firstCat?.slug ? [firstCat.slug] : [],
        lockedSize: null,
        allowDuplicates: true,
      },
    ]);
  }

  function autoFillFromDescription() {
    setExpanded(true);
    const catalog = buildCatalogCategoriesForInference(categories, products);
    const inferred = inferEditableStepConfigs(
      { name: dealName, description: dealDescription },
      catalog
    );
    if (inferred.length > 0) {
      onChange(inferred);
    }
  }

  function updateStep(idx: number, patch: Partial<DealBuilderStepConfig>) {
    onChange(steps.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  return (
    <div className="rounded-xl border border-border-warm bg-cream/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-char cursor-pointer"
        >
          {expanded ? <ChevronUp className="h-3.5 w-3.5 text-ember" /> : <ChevronDown className="h-3.5 w-3.5 text-ember" />}
          Guided Builder Steps ({steps.length})
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={autoFillFromDescription}
            className="inline-flex items-center gap-1 rounded-lg border border-saffron/60 bg-saffron/20 px-2 py-1 text-[11px] font-bold text-char hover:bg-saffron/35 cursor-pointer"
          >
            <Sparkles className="h-3 w-3 text-ember" /> Auto-Fill from Description
          </button>
          <button
            type="button"
            onClick={addStep}
            className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-white px-2 py-1 text-[11px] font-bold text-char hover:border-ember cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add Step
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2.5 pt-1">
          {steps.length === 0 ? (
            <p className="text-[11px] text-smoke">
              No custom steps saved. Storefront automatically infers steps from the deal description — or click <strong>Auto-Fill</strong> to customize exact limits &amp; locked sizes here.
            </p>
          ) : (
            steps.map((step, idx) => (
              <div
                key={step.id}
                className="rounded-lg border border-border-warm bg-white p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-ember">
                    Step {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange(steps.filter((_, i) => i !== idx))}
                    className="text-smoke hover:text-chilli cursor-pointer"
                    aria-label="Remove step"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => updateStep(idx, { title: e.target.value })}
                    placeholder="Choose 3 Large Pizzas"
                    className="sm:col-span-2 rounded-lg border border-border-warm bg-cream px-2 py-1.5 text-xs font-semibold text-char"
                  />
                  <div>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={step.requiredQty}
                      onChange={(e) =>
                        updateStep(idx, {
                          requiredQty: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                        })
                      }
                      aria-label="Exact pick limit"
                      title="Exact pick limit"
                      className="w-full rounded-lg border border-border-warm bg-cream px-2 py-1.5 font-mono text-xs text-char"
                    />
                  </div>
                  <select
                    value={step.lockedSize ?? ''}
                    onChange={(e) =>
                      updateStep(idx, { lockedSize: e.target.value || null })
                    }
                    className="rounded-lg border border-border-warm bg-cream px-2 py-1.5 text-xs text-char"
                  >
                    {LOCKED_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    value={step.sourceType === 'PRODUCTS' ? 'PRODUCTS' : 'CATEGORY'}
                    onChange={(e) => {
                      const nextType = e.target.value as 'CATEGORY' | 'PRODUCTS';
                      updateStep(idx, {
                        sourceType: nextType,
                        ...(nextType === 'CATEGORY'
                          ? { productIds: undefined }
                          : { categoryIds: undefined, categorySlugs: undefined }),
                      });
                    }}
                    className="rounded-lg border border-border-warm bg-cream px-2 py-1.5 text-xs text-char"
                  >
                    <option value="CATEGORY">Entire Category</option>
                    <option value="PRODUCTS">Specific Products</option>
                  </select>

                  {step.sourceType === 'PRODUCTS' ? (
                    <select
                      multiple
                      value={step.productIds ?? []}
                      onChange={(e) => {
                        const selected = [...e.target.selectedOptions].map((o) => o.value);
                        updateStep(idx, { productIds: selected });
                      }}
                      className="sm:col-span-2 h-20 rounded-lg border border-border-warm bg-cream px-2 py-1 text-[11px] text-char"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={step.categoryIds?.[0] ?? ''}
                      onChange={(e) => {
                        const cat = categories.find((c) => c.id === e.target.value);
                        updateStep(idx, {
                          categoryIds: cat ? [cat.id] : [],
                          categorySlugs: cat?.slug ? [cat.slug] : [],
                        });
                      }}
                      className="sm:col-span-2 rounded-lg border border-border-warm bg-cream px-2 py-1.5 text-xs text-char"
                    >
                      <option value="">Select category...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-smoke cursor-pointer">
                  <input
                    type="checkbox"
                    checked={step.allowDuplicates !== false}
                    onChange={(e) => updateStep(idx, { allowDuplicates: e.target.checked })}
                    className="accent-ember"
                  />
                  Allow choosing the same flavor more than once
                </label>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function DealsManager({
  data,
  view = 'all',
  categories = [],
  products = [],
}: {
  data: DealsData;
  view?: 'all' | 'deals' | 'coupons' | 'loyalty';
  categories?: DealCategoryOption[];
  products?: DealProductOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Deal form
  const [dealName, setDealName] = useState('');
  const [dealDesc, setDealDesc] = useState('');
  const [dealImageUrl, setDealImageUrl] = useState('');
  const [dealPriceDollars, setDealPriceDollars] = useState('22.00');
  const [dealBadge, setDealBadge] = useState('TODAY’S SPECIAL');
  const [dealChannels, setDealChannels] = useState<'WEB' | 'TILL' | 'BOTH'>('BOTH');
  const [dealFeatured, setDealFeatured] = useState(false);
  const [dealBuilderSteps, setDealBuilderSteps] = useState<DealBuilderStepConfig[]>([]);

  // Inline edit deal state
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [editDealName, setEditDealName] = useState('');
  const [editDealDesc, setEditDealDesc] = useState('');
  const [editDealImageUrl, setEditDealImageUrl] = useState('');
  const [editDealPrice, setEditDealPrice] = useState('0.00');
  const [editDealBadge, setEditDealBadge] = useState('');
  const [editDealChannels, setEditDealChannels] = useState<'WEB' | 'TILL' | 'BOTH'>('BOTH');
  const [editDealBuilderSteps, setEditDealBuilderSteps] = useState<DealBuilderStepConfig[]>([]);

  // Coupon form
  const [cCode, setCCode] = useState('');
  const [cKind, setCKind] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [cValue, setCValue] = useState('15');
  const [cMinSpendDollars, setCMinSpendDollars] = useState('25');
  const [cMaxUses, setCMaxUses] = useState('');
  const [cFirstOnly, setCFirstOnly] = useState(false);

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createDealAction({
        name: dealName,
        description: dealDesc,
        imageUrl: dealImageUrl || null,
        priceCents: Math.round((Number(dealPriceDollars) || 0) * 100),
        badgeText: dealBadge,
        channels: dealChannels,
        isFeatured: dealFeatured,
        builderSteps: dealBuilderSteps.length > 0 ? dealBuilderSteps : undefined,
      });
      if (res.ok) {
        setDealName('');
        setDealDesc('');
        setDealImageUrl('');
        setDealFeatured(false);
        setDealBuilderSteps([]);
        setFeedback({ type: 'ok', text: `Deal "${res.data.name}" created.` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  function startEditDeal(d: DealsData['deals'][number]) {
    setEditingDealId(d.id);
    setEditDealName(d.name);
    setEditDealDesc(d.description);
    setEditDealImageUrl(d.imageUrl ?? '');
    setEditDealPrice((d.priceCents / 100).toFixed(2));
    setEditDealBadge(d.badgeText);
    setEditDealChannels((d.channels as 'WEB' | 'TILL' | 'BOTH') || 'BOTH');
    setEditDealBuilderSteps(data.dealBuilders?.[d.id]?.steps ?? []);
  }

  function handleSaveDeal(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateDealAction({
        id,
        name: editDealName,
        description: editDealDesc,
        imageUrl: editDealImageUrl || null,
        priceCents: Math.round((Number(editDealPrice) || 0) * 100),
        badgeText: editDealBadge,
        channels: editDealChannels,
        builderSteps: editDealBuilderSteps,
      });
      if (res.ok) {
        setEditingDealId(null);
        setFeedback({ type: 'ok', text: `Saved "${res.data.name}".` });
        router.refresh();
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  }

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const val =
      cKind === 'PERCENT'
        ? Math.round(Number(cValue) || 0)
        : Math.round((Number(cValue) || 0) * 100);
    startTransition(async () => {
      const res = await createCouponAction({
        code: cCode,
        kind: cKind,
        value: val,
        minSpendCents: Math.round((Number(cMinSpendDollars) || 0) * 100),
        maxUses: cMaxUses ? Number(cMaxUses) : null,
        firstOrderOnly: cFirstOnly,
      });
      if (res.ok) {
        setCCode('');
        setFeedback({ type: 'ok', text: `Coupon ${res.data.code} created.` });
      } else {
        setFeedback({ type: 'err', text: res.error.message });
      }
    });
  };

  const showLoyalty = view === 'all' || view === 'loyalty';
  const showDeals = view === 'all' || view === 'deals';
  const showCoupons = view === 'all' || view === 'coupons';

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Loyalty summary banner */}
      {showLoyalty && (
        data.loyaltyRule ? (
          <div className="rounded-2xl border border-saffron/40 bg-saffron/15 px-5 py-4 text-sm text-char">
            <span className="font-display font-bold">Loyalty Program Active:</span> Earn{' '}
            <span className="font-mono font-bold">{data.loyaltyRule.pointsPerDollar} pt</span> per
            $1 spent · Redeem{' '}
            <span className="font-mono font-bold">{data.loyaltyRule.redeemPointsBlock} pts</span>{' '}
            for{' '}
            <span className="font-mono font-bold">
              {formatAUD(data.loyaltyRule.redeemValueCents)}
            </span>{' '}
            off.
          </div>
        ) : (
          view === 'loyalty' && (
            <div className="rounded-2xl border border-border-warm bg-white px-5 py-6 text-sm text-smoke">
              No loyalty program rules configured yet.
            </div>
          )
        )
      )}

      {/* Forms */}
      {(showDeals || showCoupons) && (
      <div className={view === 'all' ? 'grid gap-6 lg:grid-cols-2' : 'space-y-6'}>
        {/* Create Deal */}
        {showDeals && (
        <form
          onSubmit={handleCreateDeal}
          className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-ember" />
            <h2 className="font-display text-lg font-bold text-char">Create Combo Deal</h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-smoke">Deal Name</label>
              <input
                type="text"
                required
                value={dealName}
                onChange={(e) => setDealName(e.target.value)}
                placeholder="Late Night HSP + Can Combo"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Price (AUD $)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                required
                value={dealPriceDollars}
                onChange={(e) => setDealPriceDollars(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Badge Text</label>
              <input
                type="text"
                value={dealBadge}
                onChange={(e) => setDealBadge(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Channels</label>
              <select
                value={dealChannels}
                onChange={(e) => setDealChannels(e.target.value as 'WEB' | 'TILL' | 'BOTH')}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              >
                <option value="BOTH">Web & Till</option>
                <option value="WEB">Web Only</option>
                <option value="TILL">Till Only</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-smoke">Description</label>
              <input
                type="text"
                value={dealDesc}
                onChange={(e) => setDealDesc(e.target.value)}
                placeholder="e.g. Any 2 Large Pizzas + Garlic Bread + 1.25L Drink"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              />
            </div>
            <div className="sm:col-span-2">
              <AdminImageUploadField
                label="Special / Deal Photo"
                value={dealImageUrl}
                onChange={setDealImageUrl}
                presets={DEAL_IMAGE_PRESETS}
                disabled={isPending}
              />
            </div>
            <div className="sm:col-span-2">
              <DealBuilderStepsEditor
                steps={dealBuilderSteps}
                onChange={setDealBuilderSteps}
                categories={categories}
                products={products}
                dealName={dealName}
                dealDescription={dealDesc}
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-char cursor-pointer">
              <input
                type="checkbox"
                checked={dealFeatured}
                onChange={(e) => setDealFeatured(e.target.checked)}
                className="rounded accent-ember"
              />
              <Star className="h-3.5 w-3.5 text-saffron" />
              Feature this special in the homepage Hero banner
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-ember px-4 py-2.5 text-sm font-semibold text-cream hover:bg-ember-dark disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Create Deal
            </button>
          </div>
        </form>
        )}

        {/* Create Coupon */}
        {showCoupons && (
        <form
          onSubmit={handleCreateCoupon}
          className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-ember" />
            <h2 className="font-display text-lg font-bold text-char">Create Coupon Code</h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-smoke">Code</label>
              <input
                type="text"
                required
                value={cCode}
                onChange={(e) => setCCode(e.target.value.toUpperCase())}
                placeholder="STAR15"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm uppercase text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Kind</label>
              <select
                value={cKind}
                onChange={(e) => setCKind(e.target.value as 'PERCENT' | 'FIXED')}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-sm text-char"
              >
                <option value="PERCENT">Percentage (%)</option>
                <option value="FIXED">Fixed Amount ($)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">
                {cKind === 'PERCENT' ? 'Percent Off (%)' : 'Amount Off ($)'}
              </label>
              <input
                type="number"
                step={cKind === 'PERCENT' ? '1' : '0.5'}
                min="1"
                required
                value={cValue}
                onChange={(e) => setCValue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Min Spend ($)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={cMinSpendDollars}
                onChange={(e) => setCMinSpendDollars(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-smoke">Max Uses (optional)</label>
              <input
                type="number"
                min="1"
                value={cMaxUses}
                onChange={(e) => setCMaxUses(e.target.value)}
                placeholder="Unlimited"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 font-mono text-sm text-char"
              />
            </div>
            <div className="flex items-end">
              <label className="flex w-full items-center gap-2 rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-medium text-char">
                <input
                  type="checkbox"
                  checked={cFirstOnly}
                  onChange={(e) => setCFirstOnly(e.target.checked)}
                  className="h-4 w-4 accent-ember"
                />
                First order only
              </label>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-char px-4 py-2.5 text-sm font-semibold text-cream hover:bg-char-soft disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Create Coupon
            </button>
          </div>
        </form>
        )}
      </div>
      )}

      {/* Deals List */}
      {showDeals && (
      <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-char">
              Specials &amp; Combo Deals ({data.deals.length})
            </h2>
            <p className="text-xs text-smoke">
              Click <strong>Feature in Hero</strong> on any active special to showcase it at the top
              of the homepage (only one item is featured in the hero at a time).
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.deals.map((d) => {
            const isEditing = editingDealId === d.id;
            if (isEditing) {
              return (
                <div
                  key={d.id}
                  className="rounded-xl border border-ember/50 bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-ember">Edit Deal</span>
                    <button
                      type="button"
                      onClick={() => setEditingDealId(null)}
                      className="text-smoke hover:text-char"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editDealName}
                    onChange={(e) => setEditDealName(e.target.value)}
                    placeholder="Deal name"
                    className="w-full rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-xs font-semibold text-char"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={editDealPrice}
                      onChange={(e) => setEditDealPrice(e.target.value)}
                      className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 font-mono text-xs text-char"
                    />
                    <input
                      type="text"
                      value={editDealBadge}
                      onChange={(e) => setEditDealBadge(e.target.value)}
                      placeholder="Badge"
                      className="rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-xs text-char"
                    />
                  </div>
                  <select
                    value={editDealChannels}
                    onChange={(e) => setEditDealChannels(e.target.value as 'WEB' | 'TILL' | 'BOTH')}
                    className="w-full rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-xs text-char"
                  >
                    <option value="BOTH">Web &amp; Till</option>
                    <option value="WEB">Web Only</option>
                    <option value="TILL">Till Only</option>
                  </select>
                  <input
                    type="text"
                    value={editDealDesc}
                    onChange={(e) => setEditDealDesc(e.target.value)}
                    placeholder="Short description"
                    className="w-full rounded-lg border border-border-warm bg-cream px-2.5 py-1.5 text-xs text-char"
                  />
                  <AdminImageUploadField
                    label="Photo"
                    value={editDealImageUrl}
                    onChange={setEditDealImageUrl}
                    presets={DEAL_IMAGE_PRESETS}
                    disabled={isPending}
                  />
                  <DealBuilderStepsEditor
                    steps={editDealBuilderSteps}
                    onChange={setEditDealBuilderSteps}
                    categories={categories}
                    products={products}
                    dealName={editDealName}
                    dealDescription={editDealDesc}
                  />
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSaveDeal(d.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark"
                    >
                      <Save className="h-3.5 w-3.5" /> Save
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={d.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  d.isFeatured
                    ? 'border-saffron bg-saffron/10 ring-1 ring-saffron/40'
                    : d.active
                      ? 'border-border-warm bg-cream/40'
                      : 'border-border-warm/50 opacity-60'
                }`}
              >
                <div>
                  {d.imageUrl && (
                    <div className="mb-2.5 h-28 w-full overflow-hidden rounded-lg border border-border-warm bg-cream">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={d.imageUrl} alt={d.name} className="h-full w-full object-cover" />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-ember/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ember">
                      {d.badgeText}
                    </span>
                    <span className="font-mono text-base font-bold text-char tabular-nums">
                      {formatAUD(d.priceCents)}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-char">{d.name}</h3>
                  {d.description && <p className="mt-1 text-xs text-smoke">{d.description}</p>}
                  {d.itemsSummary && (
                    <p className="mt-1 text-[11px] font-medium text-char/80">{d.itemsSummary}</p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-border-warm pt-3 text-xs">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await toggleDealFeaturedAction({ id: d.id });
                        if (res.ok) {
                          setFeedback({
                            type: 'ok',
                            text: res.data.isFeatured
                              ? `"${d.name}" is now featured in the homepage Hero!`
                              : `Removed "${d.name}" from homepage Hero.`,
                          });
                          router.refresh();
                        } else {
                          setFeedback({ type: 'err', text: res.error.message });
                        }
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer ${
                      d.isFeatured
                        ? 'bg-saffron text-char hover:bg-saffron/85'
                        : 'border border-border-warm bg-white text-char hover:border-saffron'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${d.isFeatured ? 'fill-char' : ''}`} />
                    {d.isFeatured ? 'Featured in Hero' : 'Feature in Hero'}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => startEditDeal(d)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-white px-2 py-1 font-semibold text-char hover:border-ember cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await toggleDealAction({ id: d.id });
                          if (res.ok) router.refresh();
                          else setFeedback({ type: 'err', text: res.error.message });
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                        d.active
                          ? 'bg-herb/15 text-herb hover:bg-herb/25'
                          : 'bg-char/10 text-smoke hover:bg-char/20'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {d.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {/* Coupons List */}
      {showCoupons && (
      <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs">
        <h2 className="font-display text-lg font-bold text-char">
          Coupons ({data.coupons.length})
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.coupons.map((c) => (
            <div
              key={c.id}
              className={`flex flex-col justify-between rounded-xl border p-4 ${
                c.active ? 'border-border-warm bg-cream/40' : 'border-border-warm/50 opacity-60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-base font-bold text-ember">{c.code}</span>
                  <span className="font-mono text-sm font-bold text-char">
                    {c.kind === 'PERCENT' ? `${c.value}% OFF` : `${formatAUD(c.value)} OFF`}
                  </span>
                </div>
                <div className="mt-1 text-xs text-smoke">
                  Min spend: {formatAUD(c.minSpendCents)} · Uses: {c.usedCount}
                  {c.maxUses ? `/${c.maxUses}` : ' (∞)'}
                </div>
                {c.firstOrderOnly && (
                  <span className="mt-1.5 inline-block rounded bg-saffron/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-char">
                    FIRST ORDER ONLY
                  </span>
                )}
              </div>
              <div className="mt-3 flex justify-end border-t border-border-warm pt-3">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const res = await toggleCouponAction({ id: c.id });
                      if (!res.ok) setFeedback({ type: 'err', text: res.error.message });
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    c.active
                      ? 'bg-herb/15 text-herb hover:bg-herb/25'
                      : 'bg-char/10 text-smoke hover:bg-char/20'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {c.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
