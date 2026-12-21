'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Layers, Plus, Save, Trash2, UtensilsCrossed } from 'lucide-react';
import type { BanquetComponentsAdminData } from '@/modules/kitchen/queries';
import {
  saveProductKitchenComponentsAction,
  updateModifierGroupStationAction,
} from '@/modules/kitchen/component-actions';

interface EditableComponentRow {
  localKey: string;
  stationId: string;
  label: string;
  quantityPerBase: number;
  scaleWithGuests: boolean;
}

interface BanquetComponentsPanelProps {
  data: BanquetComponentsAdminData;
}

export function BanquetComponentsPanel({ data }: BanquetComponentsPanelProps) {
  const router = useRouter();
  const [selectedProductId, setSelectedProductId] = useState<string>(
    data.products[0]?.id ?? ''
  );
  const [rowsByProduct, setRowsByProduct] = useState<Record<string, EditableComponentRow[]>>(
    () => {
      const init: Record<string, EditableComponentRow[]> = {};
      for (const p of data.products) {
        init[p.id] = p.components.map((c, idx) => ({
          localKey: c.id || `${p.id}-${idx}`,
          stationId: c.stationId,
          label: c.label,
          quantityPerBase: c.quantityPerBase,
          scaleWithGuests: c.scaleWithGuests,
        }));
      }
      return init;
    }
  );
  const [groupStations, setGroupStations] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const g of data.modifierGroups) {
      init[g.id] = g.stationId ?? '';
    }
    return init;
  });
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const selectedProduct = data.products.find((p) => p.id === selectedProductId) ?? null;
  const currentRows = selectedProduct ? rowsByProduct[selectedProduct.id] ?? [] : [];

  function updateRow(idx: number, patch: Partial<EditableComponentRow>) {
    if (!selectedProduct) return;
    setRowsByProduct((prev) => {
      const list = [...(prev[selectedProduct.id] ?? [])];
      const existing = list[idx];
      if (!existing) return prev;
      list[idx] = { ...existing, ...patch };
      return { ...prev, [selectedProduct.id]: list };
    });
  }

  function addRow() {
    if (!selectedProduct) return;
    const defaultStationId = data.stations[0]?.id ?? '';
    setRowsByProduct((prev) => {
      const list = [...(prev[selectedProduct.id] ?? [])];
      list.push({
        localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stationId: defaultStationId,
        label: '',
        quantityPerBase: 1,
        scaleWithGuests: true,
      });
      return { ...prev, [selectedProduct.id]: list };
    });
  }

  function removeRow(idx: number) {
    if (!selectedProduct) return;
    setRowsByProduct((prev) => {
      const list = [...(prev[selectedProduct.id] ?? [])];
      list.splice(idx, 1);
      return { ...prev, [selectedProduct.id]: list };
    });
  }

  function handleSaveComponents() {
    if (!selectedProduct) return;
    setStatusMsg(null);
    const cleaned = currentRows
      .map((r) => ({
        stationId: r.stationId,
        label: r.label.trim(),
        quantityPerBase: Math.max(1, Math.floor(r.quantityPerBase || 1)),
        scaleWithGuests: r.scaleWithGuests,
      }))
      .filter((r) => r.label.length > 0 && r.stationId.length > 0);

    startTransition(async () => {
      const res = await saveProductKitchenComponentsAction({
        productId: selectedProduct.id,
        components: cleaned,
      });
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: res.error.message });
        return;
      }
      setStatusMsg({
        kind: 'ok',
        text: `Saved ${res.data.count} kitchen component(s) for ${selectedProduct.name}.`,
      });
      router.refresh();
    });
  }

  function handleModifierStationChange(modifierGroupId: string, nextStationId: string) {
    setGroupStations((prev) => ({ ...prev, [modifierGroupId]: nextStationId }));
    setStatusMsg(null);
    startTransition(async () => {
      const res = await updateModifierGroupStationAction({
        modifierGroupId,
        stationId: nextStationId || null,
      });
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: res.error.message });
        return;
      }
      setStatusMsg({ kind: 'ok', text: 'Updated modifier group station routing.' });
      router.refresh();
    });
  }

  return (
    <section
      data-testid="banquet-components-panel"
      className="rounded-3xl border border-border-warm bg-white p-6 shadow-sm space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-ember">
            <Layers className="h-3.5 w-3.5" />
            Multi-Station KDS Splitting
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-char">
            Banquet Kitchen Components &amp; Modifier Routing
          </h2>
          <p className="mt-0.5 text-sm text-smoke">
            Configure implicit included items (e.g. Plain Turkish Bread, Skewers, Parma Chicken)
            and cross-station modifier routing so Banquets automatically split across Grill, Pizza
            &amp; Pide Oven, Fryer, and Counter KDS screens.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${
            statusMsg.kind === 'ok'
              ? 'border border-herb/30 bg-herb/10 text-herb'
              : 'border border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Product Kitchen Components Editor */}
      {data.products.length > 0 && (
        <div className="space-y-4 rounded-2xl border border-border-warm bg-cream/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="banquet-product-select"
                className="text-xs font-bold uppercase tracking-wider text-smoke"
              >
                Banquet / Composite Product:
              </label>
              <select
                id="banquet-product-select"
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setStatusMsg(null);
                }}
                className="rounded-xl border border-border-warm bg-white px-3 py-2 text-sm font-semibold text-char focus:border-ember focus:outline-none"
              >
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Base {p.baseGroupSize} · {(rowsByProduct[p.id] ?? []).length} items)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-white px-3 py-2 text-xs font-bold text-char hover:border-ember transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Component
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleSaveComponents}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ember px-4 py-2 text-xs font-bold text-cream hover:bg-ember-dark disabled:opacity-50 transition cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save Components
              </button>
            </div>
          </div>

          {currentRows.length === 0 ? (
            <p className="text-xs text-smoke italic">
              No implicit kitchen components configured for this product yet.
            </p>
          ) : (
            <div className="space-y-2">
              {currentRows.map((row, idx) => (
                <div
                  key={row.localKey}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-border-warm bg-white p-2.5"
                >
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Target station"
                      value={row.stationId}
                      onChange={(e) => updateRow(idx, { stationId: e.target.value })}
                      className="w-full rounded-lg border border-border-warm bg-cream/40 px-2.5 py-1.5 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                    >
                      {data.stations.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => updateRow(idx, { label: e.target.value })}
                      placeholder="e.g. Plain Turkish Bread"
                      className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs font-semibold text-char focus:border-ember focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-1.5">
                    <span className="text-[11px] text-smoke">Qty:</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={row.quantityPerBase}
                      onChange={(e) =>
                        updateRow(idx, {
                          quantityPerBase: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })
                      }
                      className="w-16 rounded-lg border border-border-warm bg-white px-2 py-1.5 text-center font-mono text-xs font-bold text-char focus:border-ember focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-char cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.scaleWithGuests}
                        onChange={(e) => updateRow(idx, { scaleWithGuests: e.target.checked })}
                        className="rounded border-border-warm text-ember focus:ring-ember"
                      />
                      Scale w/ guests
                    </label>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      aria-label="Remove component"
                      className="rounded-lg p-1.5 text-smoke hover:bg-chilli/10 hover:text-chilli transition cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modifier Group Station Routing */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-smoke">
          <UtensilsCrossed className="h-3.5 w-3.5 text-ember" />
          Modifier Group Station Overrides
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {data.modifierGroups.map((group) => (
            <div
              key={group.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border-warm bg-cream/30 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-char">{group.name}</p>
                <p className="text-[11px] text-smoke">
                  Used on {group.productCount} product{group.productCount === 1 ? '' : 's'}
                </p>
              </div>
              <select
                aria-label={`Station for ${group.name}`}
                disabled={isPending}
                value={groupStations[group.id] ?? ''}
                onChange={(e) => handleModifierStationChange(group.id, e.target.value)}
                className="shrink-0 rounded-lg border border-border-warm bg-white px-2.5 py-1.5 text-xs font-semibold text-char focus:border-ember focus:outline-none"
              >
                <option value="">Follow Product Station</option>
                {data.stations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
