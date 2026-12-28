'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Plug,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  DeliveryIntegrationsPageData,
  IntegrationConfigDTO,
} from '@/modules/integrations/queries';
import {
  deleteExternalMenuMappingAction,
  saveExternalIntegrationAction,
  simulateExternalOrderAction,
  upsertExternalMenuMappingAction,
} from '@/modules/integrations/actions';
import type { IntegrationProvider } from '@/modules/integrations/types';
import { formatAUD } from '@/lib/money';
import { formatStoreDateTime } from '@/lib/time';

interface ProviderFormState {
  enabled: boolean;
  autoAccept: boolean;
  externalStoreId: string;
  webhookSecret: string;
  apiKey: string;
  fallbackStationId: string;
}

export function DeliveryIntegrationsPanel({
  data,
}: {
  data: DeliveryIntegrationsPageData;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedProvider, setSelectedProvider] = useState<IntegrationProvider>('SQUARE_BRIDGE');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [forms, setForms] = useState<Record<IntegrationProvider, ProviderFormState>>(() => {
    const map = {} as Record<IntegrationProvider, ProviderFormState>;
    for (const item of data.integrations) {
      map[item.provider] = {
        enabled: item.enabled,
        autoAccept: item.autoAccept,
        externalStoreId: item.externalStoreId,
        webhookSecret: '',
        apiKey: '',
        fallbackStationId: item.fallbackStationId ?? data.stations[0]?.id ?? '',
      };
    }
    return map;
  });

  // SKU mapping form
  const [mapProvider, setMapProvider] = useState<
    'SQUARE_BRIDGE' | 'DELIVERECT' | 'DOSHII' | 'UBER_EATS' | 'DOORDASH'
  >('SQUARE_BRIDGE');
  const [mapSku, setMapSku] = useState('');
  const [mapName, setMapName] = useState('');
  const [mapVariantId, setMapVariantId] = useState(data.variants[0]?.id ?? '');

  const activeIntegration: IntegrationConfigDTO =
    data.integrations.find((i) => i.provider === selectedProvider) ?? data.integrations[0]!;
  const activeForm = forms[activeIntegration.provider];

  const webhookUrl = `${data.appUrl}${activeIntegration.webhookPath}`;

  function updateForm(
    provider: IntegrationProvider,
    patch: Partial<ProviderFormState>
  ) {
    setForms((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], ...patch },
    }));
  }

  function handleCopy(text: string, slug: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  }

  function handleSaveProvider(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const provider = activeIntegration.provider;
    const form = forms[provider];
    startTransition(async () => {
      const res = await saveExternalIntegrationAction({
        provider,
        enabled: form.enabled,
        autoAccept: form.autoAccept,
        externalStoreId: form.externalStoreId,
        webhookSecret: form.webhookSecret || undefined,
        apiKey: form.apiKey || undefined,
        fallbackStationId: form.fallbackStationId || null,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      updateForm(provider, { webhookSecret: '', apiKey: '' });
      setFeedback({
        type: 'ok',
        text: `${activeIntegration.displayName} settings saved.`,
      });
      router.refresh();
    });
  }

  function handleSimulate(channel: 'UBER_EATS' | 'DOORDASH') {
    setFeedback(null);
    startTransition(async () => {
      const res = await simulateExternalOrderAction({
        provider: activeIntegration.provider,
        channel,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      const label = channel === 'UBER_EATS' ? 'Uber Eats' : 'DoorDash';
      setFeedback({
        type: 'ok',
        text: `Test ${label} order ${res.data.orderNumber} (${res.data.externalDisplayId}) sent straight to KDS & Till!`,
      });
      router.refresh();
    });
  }

  function handleAddMapping(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await upsertExternalMenuMappingAction({
        provider: mapProvider,
        externalSku: mapSku,
        externalName: mapName,
        variantId: mapVariantId,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      setMapSku('');
      setMapName('');
      setFeedback({ type: 'ok', text: 'Menu SKU mapping saved.' });
      router.refresh();
    });
  }

  function handleDeleteMapping(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteExternalMenuMappingAction({ id });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error.message });
        return;
      }
      setFeedback({ type: 'ok', text: 'Mapping removed.' });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'border-herb/30 bg-herb/10 text-herb'
              : 'border-chilli/30 bg-chilli/10 text-chilli'
          }`}
        >
          <span>{feedback.text}</span>
          <Link
            href="/station/all"
            className="inline-flex items-center gap-1 rounded-lg bg-char px-2.5 py-1 text-xs font-bold text-cream hover:bg-ember transition shrink-0"
          >
            Open KDS <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      )}

      {/* Provider Selector Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {data.integrations.map((item) => {
          const isSelected = item.provider === selectedProvider;
          return (
            <button
              key={item.provider}
              type="button"
              onClick={() => setSelectedProvider(item.provider)}
              className={`text-left rounded-2xl border p-4 transition cursor-pointer ${
                isSelected
                  ? 'border-ember bg-white ring-2 ring-ember/20 shadow-sm'
                  : 'border-border-warm bg-white/80 hover:border-ember/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-char px-2 py-0.5 font-mono text-[11px] font-bold text-saffron">
                  <Plug className="h-3 w-3" />
                  {item.provider}
                </span>
                <div className="flex items-center gap-1.5">
                  {item.recommended && (
                    <span className="rounded-full bg-ember/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ember">
                      Recommended
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                      item.enabled
                        ? 'bg-herb/15 text-herb'
                        : 'bg-smoke/15 text-smoke'
                    }`}
                  >
                    {item.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
              <h2 className="mt-2.5 font-display text-lg font-bold text-char">
                {item.displayName}
              </h2>
              <p className="mt-1 text-xs text-smoke line-clamp-2">{item.tagline}</p>
              <p className="mt-2 font-mono text-[11px] text-smoke">
                Last webhook:{' '}
                {item.lastWebhookAt
                  ? formatStoreDateTime(item.lastWebhookAt)
                  : 'Never'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Provider Configuration + Live Simulator */}
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSaveProvider}
          className="lg:col-span-2 rounded-2xl border border-border-warm bg-white p-5 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
            <div>
              <h3 className="font-display text-xl font-bold text-char">
                {activeIntegration.displayName}
              </h3>
              <p className="text-xs text-smoke mt-0.5">{activeIntegration.tagline}</p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-border-warm bg-cream/60 px-3 py-2 text-sm font-semibold text-char cursor-pointer">
              <input
                type="checkbox"
                checked={activeForm.enabled}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, { enabled: e.target.checked })
                }
                className="h-4 w-4 accent-ember"
              />
              Enable Webhook Ingestion
            </label>
          </div>

          {/* Copyable Webhook URL */}
          <div className="rounded-xl border border-border-warm bg-cream/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-smoke">
                Webhook Endpoint URL (POST)
              </span>
              <span className="font-mono text-[11px] text-smoke">
                Header: <code className="text-char font-semibold">{activeIntegration.signatureHeader}</code>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="w-full rounded-lg border border-border-warm bg-white px-3 py-2 font-mono text-xs text-char"
              />
              <button
                type="button"
                onClick={() => handleCopy(webhookUrl, activeIntegration.slug)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-char px-3 py-2 text-xs font-bold text-cream hover:bg-ember transition shrink-0 cursor-pointer"
              >
                {copiedSlug === activeIntegration.slug ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-saffron" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                External Store / Location ID
              </label>
              <input
                type="text"
                value={activeForm.externalStoreId}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, { externalStoreId: e.target.value })
                }
                placeholder="e.g. L9X8K2M..."
                className="w-full rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                Fallback KDS Station (Unmapped SKUs)
              </label>
              <select
                value={activeForm.fallbackStationId}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, {
                    fallbackStationId: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
              >
                {data.stations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                Webhook Signing Secret (AES-256 Encrypted)
              </label>
              <input
                type="password"
                value={activeForm.webhookSecret}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, { webhookSecret: e.target.value })
                }
                placeholder={
                  activeIntegration.hasWebhookSecret
                    ? `Saved (${activeIntegration.webhookSecretMasked}) — enter new to rotate`
                    : 'Paste HMAC signing secret'
                }
                className="w-full rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                Outbound API Key (Optional Status Sync)
              </label>
              <input
                type="password"
                value={activeForm.apiKey}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, { apiKey: e.target.value })
                }
                placeholder={
                  activeIntegration.hasApiKey
                    ? `Saved (${activeIntegration.apiKeyMasked}) — enter new to rotate`
                    : 'Optional API key for READY sync'
                }
                className="w-full rounded-xl border border-border-warm bg-white px-3 py-2 text-sm text-char focus:border-ember focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-warm">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-smoke cursor-pointer">
              <input
                type="checkbox"
                checked={activeForm.autoAccept}
                onChange={(e) =>
                  updateForm(activeIntegration.provider, { autoAccept: e.target.checked })
                }
                className="h-4 w-4 accent-ember"
              />
              Auto-accept orders straight to KDS stations
            </label>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-2.5 text-sm font-bold text-cream hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              {isPending ? 'Saving…' : 'Save Integration'}
            </button>
          </div>
        </form>

        {/* Test Order Simulator & Setup Guide */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-char bg-char p-5 text-cream space-y-3">
            <div className="flex items-center gap-2 text-saffron font-mono text-xs font-bold uppercase tracking-wider">
              <Send className="h-4 w-4" />
              Live Pipeline Simulator
            </div>
            <p className="text-xs text-cream/75">
              Fire a realistic prepaid delivery order through{' '}
              <strong className="text-cream">{activeIntegration.provider}</strong> into
              KDS, Till, and Realtime SSE right now.
            </p>
            <div className="grid gap-2.5 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleSimulate('UBER_EATS')}
                className="w-full rounded-xl bg-[#06C167] px-4 py-2.5 text-sm font-extrabold text-char hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
              >
                Send Test Uber Eats Order
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleSimulate('DOORDASH')}
                className="w-full rounded-xl bg-[#FF3008] px-4 py-2.5 text-sm font-extrabold text-cream hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
              >
                Send Test DoorDash Order
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border-warm bg-white p-5 space-y-2.5">
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-char">
              Setup Steps
            </h4>
            <ol className="list-decimal pl-4 space-y-1.5 text-xs text-smoke">
              {activeIntegration.setupSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {/* SKU / Menu Mapping Manager */}
      <section className="rounded-2xl border border-border-warm bg-white p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-char flex items-center gap-2">
              <Link2 className="h-5 w-5 text-ember" />
              External SKU → Menu Variant Mappings
            </h3>
            <p className="text-xs text-smoke mt-0.5">
              Mapped items inherit exact KDS station routing. Unmapped items are NEVER rejected —
              they route safely to your fallback station with an <code>[UNMAPPED SKU]</code> flag.
            </p>
          </div>
          <span className="rounded-full bg-cream px-3 py-1 font-mono text-xs font-bold text-char">
            {data.mappings.length} Mappings
          </span>
        </div>

        <form
          onSubmit={handleAddMapping}
          className="grid gap-3 md:grid-cols-12 items-end rounded-xl border border-border-warm bg-cream/40 p-3.5"
        >
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-smoke mb-1">
              Provider / Channel
            </label>
            <select
              value={mapProvider}
              onChange={(e) =>
                setMapProvider(
                  e.target.value as
                    | 'SQUARE_BRIDGE'
                    | 'DELIVERECT'
                    | 'DOSHII'
                    | 'UBER_EATS'
                    | 'DOORDASH'
                )
              }
              className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            >
              <option value="SQUARE_BRIDGE">SQUARE_BRIDGE</option>
              <option value="DELIVERECT">DELIVERECT</option>
              <option value="DOSHII">DOSHII</option>
              <option value="UBER_EATS">UBER_EATS</option>
              <option value="DOORDASH">DOORDASH</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold uppercase text-smoke mb-1">
              External SKU / PLU
            </label>
            <input
              type="text"
              required
              value={mapSku}
              onChange={(e) => setMapSku(e.target.value)}
              placeholder="e.g. UBER-HSP-LRG"
              className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-smoke mb-1">
              External Name (Fallback)
            </label>
            <input
              type="text"
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              placeholder="e.g. Large Mixed HSP"
              className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-bold uppercase text-smoke mb-1">
              Local Star Kebab Variant
            </label>
            <select
              value={mapVariantId}
              onChange={(e) => setMapVariantId(e.target.value)}
              className="w-full rounded-lg border border-border-warm bg-white px-2.5 py-2 text-xs text-char"
            >
              {data.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} ({formatAUD(v.priceCents)})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isPending || !mapVariantId}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-char px-3 py-2 text-xs font-bold text-cream hover:bg-ember transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Mapping
            </button>
          </div>
        </form>

        {data.mappings.length === 0 ? (
          <p className="text-xs text-smoke py-3">
            No SKU mappings configured yet. Add mappings above to route Uber Eats / DoorDash
            items to specific menu variants and KDS stations.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-warm text-[11px] uppercase text-smoke">
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">External SKU</th>
                  <th className="py-2 pr-3">External Name</th>
                  <th className="py-2 pr-3">Local Menu Variant</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60">
                {data.mappings.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-char">
                      {m.provider}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ember font-semibold">
                      {m.externalSku}
                    </td>
                    <td className="py-2.5 pr-3 text-smoke">{m.externalName || '—'}</td>
                    <td className="py-2.5 pr-3 font-semibold text-char">{m.variantLabel}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteMapping(m.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-chilli/30 px-2 py-1 text-[11px] font-semibold text-chilli hover:bg-chilli hover:text-cream transition cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Webhook Events Audit Log */}
      <section className="rounded-2xl border border-border-warm bg-white p-5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-char">
            Recent Webhook Events
          </h3>
          <span className="font-mono text-xs text-smoke">
            Latest {data.recentEvents.length} events
          </span>
        </div>

        {data.recentEvents.length === 0 ? (
          <p className="text-xs text-smoke py-3">
            No delivery webhooks received yet. Use the Live Pipeline Simulator above to send a
            test Uber Eats or DoorDash order.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-warm text-[11px] uppercase text-smoke">
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Event Type</th>
                  <th className="py-2 pr-3">Event ID</th>
                  <th className="py-2 pr-3">Received</th>
                  <th className="py-2">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60">
                {data.recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                          ev.status === 'PROCESSED'
                            ? 'bg-herb/15 text-herb'
                            : ev.status === 'FAILED'
                              ? 'bg-chilli/15 text-chilli'
                              : 'bg-saffron/20 text-char'
                        }`}
                      >
                        {ev.status === 'PROCESSED' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : ev.status === 'FAILED' ? (
                          <XCircle className="h-3 w-3" />
                        ) : null}
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-char">
                      {ev.provider}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-smoke">{ev.eventType}</td>
                    <td className="py-2.5 pr-3 font-mono text-smoke max-w-[180px] truncate">
                      {ev.eventId}
                    </td>
                    <td className="py-2.5 pr-3 text-smoke whitespace-nowrap">
                      {formatStoreDateTime(ev.receivedAt)}
                    </td>
                    <td className="py-2.5 text-smoke">
                      {ev.errorMessage ? (
                        <span className="text-chilli font-medium">{ev.errorMessage}</span>
                      ) : ev.orderId ? (
                        <span className="font-mono text-char">Order {ev.orderId.slice(-8)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
