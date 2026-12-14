'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Power, SlidersHorizontal, Save, Link2, Unlink } from 'lucide-react';
import {
  createModifierGroupAction,
  updateModifierGroupAction,
  createModifierOptionAction,
  updateModifierOptionAction,
  toggleModifierOptionActiveAction,
  assignModifierGroupToCategoryAction,
} from '@/modules/admin/actions';
import { formatAUD } from '@/lib/money';

export interface AdminModifierGroupItem {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  freeSelectCount: number;
  extraOptionPriceCents: number;
  required: boolean;
  allowDuplicates: boolean;
  linkedProductsCount: number;
  options: Array<{
    id: string;
    name: string;
    priceDeltaCents: number;
    isDefault: boolean;
    active: boolean;
    soldOut: boolean;
  }>;
}

interface ModifiersManagerProps {
  modifierGroups: AdminModifierGroupItem[];
  categories: Array<{ id: string; name: string; productCount: number }>;
}

export function ModifiersManager({ modifierGroups, categories }: ModifiersManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create new modifier group state
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupMin, setNewGroupMin] = useState('0');
  const [newGroupMax, setNewGroupMax] = useState('3');
  const [newGroupFreeCount, setNewGroupFreeCount] = useState('0');
  const [newGroupExtraDollars, setNewGroupExtraDollars] = useState('0.00');
  const [newGroupReq, setNewGroupReq] = useState(false);
  const [newGroupDup, setNewGroupDup] = useState(false);

  // Inline edit group rules state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGrpName, setEditGrpName] = useState('');
  const [editGrpMin, setEditGrpMin] = useState('0');
  const [editGrpMax, setEditGrpMax] = useState('1');
  const [editGrpFreeCount, setEditGrpFreeCount] = useState('0');
  const [editGrpExtraDollars, setEditGrpExtraDollars] = useState('0.00');
  const [editGrpReq, setEditGrpReq] = useState(false);
  const [editGrpDup, setEditGrpDup] = useState(false);

  // Add option to group (keyed by groupId)
  const [newOptByGroup, setNewOptByGroup] = useState<
    Record<string, { name: string; priceDollars: string }>
  >({});

  // Inline edit option price/name state (keyed by optionId)
  const [editingOptId, setEditingOptId] = useState<string | null>(null);
  const [editOptName, setEditOptName] = useState('');
  const [editOptPrice, setEditOptPrice] = useState('0.00');
  const [editOptDefault, setEditOptDefault] = useState(false);
  const [editOptSoldOut, setEditOptSoldOut] = useState(false);
  const [editOptActive, setEditOptActive] = useState(true);

  // Bulk assign group to category
  const [bulkGroupId, setBulkGroupId] = useState(modifierGroups[0]?.id ?? '');
  const [bulkCategoryId, setBulkCategoryId] = useState(categories[0]?.id ?? '');
  const [bulkScale, setBulkScale] = useState(false);

  const showMsg = (type: 'ok' | 'err', text: string) => setFeedback({ type, text });

  function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createModifierGroupAction({
        name: newGroupName,
        minSelect: Math.max(0, Number(newGroupMin) || 0),
        maxSelect: Math.max(1, Number(newGroupMax) || 1),
        freeSelectCount: Math.max(0, Number(newGroupFreeCount) || 0),
        extraOptionPriceCents: Math.max(0, Math.round((Number(newGroupExtraDollars) || 0) * 100)),
        required: newGroupReq,
        allowDuplicates: newGroupDup,
      });
      if (res.ok) {
        setNewGroupName('');
        showMsg('ok', `Modifier group "${res.data.name}" created.`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function handleAddOption(groupId: string) {
    const draft = newOptByGroup[groupId] ?? { name: '', priceDollars: '0.00' };
    if (!draft.name.trim()) return;
    startTransition(async () => {
      const res = await createModifierOptionAction({
        modifierGroupId: groupId,
        name: draft.name.trim(),
        priceDeltaCents: Math.max(0, Math.round((Number(draft.priceDollars) || 0) * 100)),
        isDefault: false,
      });
      if (res.ok) {
        setNewOptByGroup((prev) => ({
          ...prev,
          [groupId]: { name: '', priceDollars: '0.00' },
        }));
        showMsg('ok', `Added "${res.data.name}" (${formatAUD(res.data.priceDeltaCents)}).`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function startEditOption(opt: AdminModifierGroupItem['options'][number]) {
    setEditingOptId(opt.id);
    setEditOptName(opt.name);
    setEditOptPrice((opt.priceDeltaCents / 100).toFixed(2));
    setEditOptDefault(opt.isDefault);
    setEditOptSoldOut(opt.soldOut);
    setEditOptActive(opt.active);
  }

  function handleSaveOption(optionId: string) {
    startTransition(async () => {
      const res = await updateModifierOptionAction({
        optionId,
        name: editOptName.trim(),
        priceDeltaCents: Math.max(0, Math.round((Number(editOptPrice) || 0) * 100)),
        isDefault: editOptDefault,
        soldOut: editOptSoldOut,
        active: editOptActive,
      });
      if (res.ok) {
        setEditingOptId(null);
        showMsg('ok', `Saved option "${res.data.name}".`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function handleToggleOptionActive(id: string) {
    startTransition(async () => {
      const res = await toggleModifierOptionActiveAction({ id });
      if (res.ok) {
        showMsg('ok', `${res.data.name} is now ${res.data.active ? 'enabled' : 'disabled'}.`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function startEditGroup(group: AdminModifierGroupItem) {
    setEditingGroupId(group.id);
    setEditGrpName(group.name);
    setEditGrpMin(String(group.minSelect));
    setEditGrpMax(String(group.maxSelect));
    setEditGrpFreeCount(String(group.freeSelectCount ?? 0));
    setEditGrpExtraDollars(((group.extraOptionPriceCents ?? 0) / 100).toFixed(2));
    setEditGrpReq(group.required);
    setEditGrpDup(group.allowDuplicates);
  }

  function handleSaveGroup(groupId: string) {
    startTransition(async () => {
      const res = await updateModifierGroupAction({
        groupId,
        name: editGrpName.trim(),
        minSelect: Math.max(0, Number(editGrpMin) || 0),
        maxSelect: Math.max(1, Number(editGrpMax) || 1),
        freeSelectCount: Math.max(0, Number(editGrpFreeCount) || 0),
        extraOptionPriceCents: Math.max(0, Math.round((Number(editGrpExtraDollars) || 0) * 100)),
        required: editGrpReq,
        allowDuplicates: editGrpDup,
      });
      if (res.ok) {
        setEditingGroupId(null);
        showMsg('ok', `Saved rules for "${res.data.name}".`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function handleToggleGroupDuplicates(group: AdminModifierGroupItem) {
    startTransition(async () => {
      const res = await updateModifierGroupAction({
        groupId: group.id,
        name: group.name,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        required: group.required,
        allowDuplicates: !group.allowDuplicates,
      });
      if (res.ok) {
        showMsg('ok', `Updated "${res.data.name}".`);
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  function handleBulkAssign(mode: 'attach' | 'detach') {
    if (!bulkGroupId || !bulkCategoryId) return;
    startTransition(async () => {
      const res = await assignModifierGroupToCategoryAction({
        categoryId: bulkCategoryId,
        modifierGroupId: bulkGroupId,
        mode,
        scaleWithGuests: bulkScale,
      });
      if (res.ok) {
        showMsg(
          'ok',
          `${mode === 'attach' ? 'Attached' : 'Detached'} group across ${res.data.affectedProducts} products.`
        );
        router.refresh();
      } else {
        showMsg('err', res.error.message);
      }
    });
  }

  return (
    <section
      id="modifiers-manager"
      className="space-y-5 rounded-2xl border border-border-warm bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ember/10 text-ember">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-char">
              Modifiers, Salads, Sauces &amp; Paid Extras
            </h2>
            <p className="text-xs text-smoke">
              Add/price options (e.g. Tabouli +$0.50, paid salads, banquet Pide/Dip choices) and
              attach groups to any category or product.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Bulk Assign to Category + Create Group row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Bulk Assign to Whole Category */}
        <div className="rounded-xl border border-border-warm bg-cream/60 p-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-char">
            Bulk Assign Group to Category (e.g., Salads → Lunch Boxes)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={bulkGroupId}
              onChange={(e) => setBulkGroupId(e.target.value)}
              aria-label="Select modifier group to assign"
              className="rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
            >
              {modifierGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.minSelect}–{g.maxSelect})
                </option>
              ))}
            </select>
            <select
              value={bulkCategoryId}
              onChange={(e) => setBulkCategoryId(e.target.value)}
              aria-label="Select target category"
              className="rounded-lg border border-border-warm bg-white px-3 py-2 text-xs font-semibold text-char"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.productCount} items)
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-char">
              <input
                type="checkbox"
                checked={bulkScale}
                onChange={(e) => setBulkScale(e.target.checked)}
                className="rounded border-border-warm accent-ember"
              />
              Scale choices with guest count (Banquets)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleBulkAssign('attach')}
                className="inline-flex items-center gap-1 rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                Attach to Category
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleBulkAssign('detach')}
                className="inline-flex items-center gap-1 rounded-lg border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-smoke hover:text-chilli disabled:opacity-50 cursor-pointer"
              >
                <Unlink className="h-3.5 w-3.5" />
                Detach
              </button>
            </div>
          </div>
        </div>

        {/* Create New Modifier Group */}
        <form
          onSubmit={handleCreateGroup}
          className="rounded-xl border border-border-warm bg-cream/60 p-4 space-y-3"
        >
          <div className="text-xs font-bold uppercase tracking-wider text-char">
            Create New Customization Group
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="text"
              required
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g. Choice of Turkish Pide"
              className="sm:col-span-6 rounded-lg border border-border-warm bg-white px-3 py-2 text-xs text-char"
            />
            <input
              type="number"
              min={0}
              max={50}
              value={newGroupMin}
              onChange={(e) => setNewGroupMin(e.target.value)}
              placeholder="Min"
              aria-label="Min selections"
              className="sm:col-span-3 rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={newGroupMax}
              onChange={(e) => setNewGroupMax(e.target.value)}
              placeholder="Max"
              aria-label="Max selections"
              className="sm:col-span-3 rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-[11px] text-smoke">
              <span>Free allowance (0 = off)</span>
              <input
                type="number"
                min={0}
                max={50}
                value={newGroupFreeCount}
                onChange={(e) => setNewGroupFreeCount(e.target.value)}
                className="w-14 rounded border border-border-warm px-1.5 py-0.5 text-right font-mono text-xs text-char"
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-[11px] text-smoke">
              <span>Extra price after free ($)</span>
              <input
                type="number"
                step="0.10"
                min="0"
                value={newGroupExtraDollars}
                onChange={(e) => setNewGroupExtraDollars(e.target.value)}
                className="w-16 rounded border border-border-warm px-1.5 py-0.5 text-right font-mono text-xs text-char"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-char">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={newGroupReq}
                  onChange={(e) => setNewGroupReq(e.target.checked)}
                  className="accent-ember"
                />
                Required
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={newGroupDup}
                  onChange={(e) => setNewGroupDup(e.target.checked)}
                  className="accent-ember"
                />
                Allow duplicates (e.g. 2× same Dip)
              </label>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1 rounded-lg bg-char px-3 py-1.5 text-xs font-semibold text-cream hover:bg-char-soft disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Group
            </button>
          </div>
        </form>
      </div>

      {/* Existing Modifier Groups & Options */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {modifierGroups.map((group) => {
          const draft = newOptByGroup[group.id] ?? { name: '', priceDollars: '0.00' };
          return (
            <div
              key={group.id}
              className="rounded-xl border border-border-warm bg-cream/30 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-warm/70 pb-2.5">
                <div>
                  <h3 className="font-display text-lg font-bold text-char">{group.name}</h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-smoke">
                    <span>
                      {group.required ? 'Required' : 'Optional'} · {group.minSelect}–{group.maxSelect}
                    </span>
                    {group.freeSelectCount > 0 && group.extraOptionPriceCents > 0 && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-ember">
                          First {group.freeSelectCount} free, +{formatAUD(group.extraOptionPriceCents)}/extra
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>{group.linkedProductsCount} products</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      editingGroupId === group.id ? setEditingGroupId(null) : startEditGroup(group)
                    }
                    className="rounded-lg border border-border-warm bg-white px-2 py-1 font-mono text-[10px] font-semibold text-char hover:border-ember cursor-pointer"
                  >
                    {editingGroupId === group.id ? 'Close' : 'Edit Rules'}
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleGroupDuplicates(group)}
                    className={`rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                      group.allowDuplicates
                        ? 'border-herb/40 bg-herb/10 text-herb'
                        : 'border-border-warm bg-white text-smoke'
                    }`}
                  >
                    {group.allowDuplicates ? 'Duplicates: ON' : 'Duplicates: OFF'}
                  </button>
                </div>
              </div>

              {editingGroupId === group.id && (
                <div className="rounded-xl border border-ember/40 bg-white p-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label className="text-[10px] font-bold uppercase text-smoke">Group Name</label>
                      <input
                        type="text"
                        value={editGrpName}
                        onChange={(e) => setEditGrpName(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-border-warm px-2.5 py-1.5 text-xs text-char"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-smoke">Min</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={editGrpMin}
                        onChange={(e) => setEditGrpMin(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-border-warm px-2 py-1.5 font-mono text-xs text-char"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-smoke">Max</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={editGrpMax}
                        onChange={(e) => setEditGrpMax(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-border-warm px-2 py-1.5 font-mono text-xs text-char"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-smoke">
                        Free Selections (e.g. 3 for Sauces, 0 = off)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={editGrpFreeCount}
                        onChange={(e) => setEditGrpFreeCount(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-border-warm px-2 py-1.5 font-mono text-xs text-char"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-smoke">
                        Extra Price After Free ($ AUD)
                      </label>
                      <input
                        type="number"
                        step="0.10"
                        min="0"
                        value={editGrpExtraDollars}
                        onChange={(e) => setEditGrpExtraDollars(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-border-warm px-2 py-1.5 font-mono text-xs text-char"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-3 text-xs text-char">
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={editGrpReq}
                          onChange={(e) => setEditGrpReq(e.target.checked)}
                          className="accent-ember"
                        />
                        Required
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={editGrpDup}
                          onChange={(e) => setEditGrpDup(e.target.checked)}
                          className="accent-ember"
                        />
                        Allow duplicates
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleSaveGroup(group.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Group Rules
                    </button>
                  </div>
                </div>
              )}

              {/* Options list */}
              <div className="space-y-1.5">
                {group.options.map((opt) => {
                  const isEditing = editingOptId === opt.id;
                  if (isEditing) {
                    return (
                      <div
                        key={opt.id}
                        className="rounded-lg border border-ember/50 bg-white p-2.5 space-y-2"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={editOptName}
                            onChange={(e) => setEditOptName(e.target.value)}
                            className="sm:col-span-7 rounded-lg border border-border-warm px-2.5 py-1.5 text-xs text-char"
                          />
                          <div className="sm:col-span-5 flex items-center gap-1">
                            <span className="font-mono text-xs text-smoke">+$</span>
                            <input
                              type="number"
                              step="0.10"
                              min="0"
                              value={editOptPrice}
                              onChange={(e) => setEditOptPrice(e.target.value)}
                              className="w-full rounded-lg border border-border-warm px-2 py-1.5 font-mono text-xs text-char"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-3">
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={editOptDefault}
                                onChange={(e) => setEditOptDefault(e.target.checked)}
                                className="accent-ember"
                              />
                              Default
                            </label>
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={editOptSoldOut}
                                onChange={(e) => setEditOptSoldOut(e.target.checked)}
                                className="accent-ember"
                              />
                              Sold Out
                            </label>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingOptId(null)}
                              className="rounded-lg border border-border-warm px-2.5 py-1 text-xs text-smoke cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleSaveOption(opt.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-ember px-2.5 py-1 text-xs font-semibold text-cream cursor-pointer"
                            >
                              <Save className="h-3 w-3" />
                              Save
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                        opt.active
                          ? 'border-border-warm/80 bg-white text-char'
                          : 'border-red-200 bg-red-50/50 text-smoke line-through'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold truncate">{opt.name}</span>
                        {opt.isDefault && (
                          <span className="rounded bg-herb/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-herb">
                            Default
                          </span>
                        )}
                        {opt.soldOut && (
                          <span className="rounded bg-chilli/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-chilli">
                            Sold Out
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-ember tabular-nums">
                          {opt.priceDeltaCents > 0 ? `+${formatAUD(opt.priceDeltaCents)}` : 'Free'}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditOption(opt)}
                          className="rounded border border-border-warm px-2 py-0.5 text-[11px] font-semibold text-char hover:bg-cream cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleOptionActive(opt.id)}
                          aria-label={opt.active ? `Disable ${opt.name}` : `Enable ${opt.name}`}
                          className="rounded border border-border-warm p-1 text-smoke hover:text-ember cursor-pointer"
                        >
                          <Power className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add option inline form */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) =>
                    setNewOptByGroup((prev) => ({
                      ...prev,
                      [group.id]: { ...draft, name: e.target.value },
                    }))
                  }
                  placeholder="New option (e.g. Olives, Jalapenos)"
                  className="flex-1 min-w-[140px] rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs text-char"
                />
                <div className="flex items-center gap-1">
                  <span className="font-mono text-xs text-smoke">+$</span>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    value={draft.priceDollars}
                    onChange={(e) =>
                      setNewOptByGroup((prev) => ({
                        ...prev,
                        [group.id]: { ...draft, priceDollars: e.target.value },
                      }))
                    }
                    aria-label={`Extra price for new option in ${group.name}`}
                    className="w-20 rounded-lg border border-border-warm bg-white px-2 py-1.5 font-mono text-xs text-char"
                  />
                </div>
                <button
                  type="button"
                  disabled={isPending || !draft.name.trim()}
                  onClick={() => handleAddOption(group.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-ember px-3 py-1.5 text-xs font-semibold text-cream hover:bg-ember-dark disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
