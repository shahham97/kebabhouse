'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  ReceiptText,
  CheckCircle2,
  AlertCircle,
  Printer,
  History,
  Usb,
  Unplug,
} from 'lucide-react';
import { saveReceiptTemplateAction } from '@/modules/admin/actions';
import { formatAUD, calcInclusiveGst } from '@/lib/money';
import type { ReceiptSlipDesignConfig } from '@/lib/store-config';
import {
  connectSerialThermalPrinter,
  disconnectSerialThermalPrinter,
  isSerialPrinterConnected,
  isWebSerialSupported,
  printSlipViaBrowserPrinter,
  printViaSerialThermalPrinter,
  type PrintableSlipPayload,
} from '@/lib/printer';
import { AdminSubTabs, useAdminTab, type AdminSubTabItem } from './AdminSubTabs';

interface TemplateRow {
  id: string;
  version: number;
  headerText: string;
  footerText: string;
  showAbn: boolean;
  showGstLine: boolean;
  active: boolean;
  createdAt: string;
}

interface BillingManagerProps {
  store: {
    name: string;
    abn: string;
    phone: string;
    email: string;
    address: string;
    gstRatePct: number;
    gstRegistered: boolean;
  };
  slipDesign: ReceiptSlipDesignConfig;
  templates: TemplateRow[];
  initialTab?: string;
}

const BILLING_TAB_KEYS = ['designer', 'history'] as const;
type BillingTabKey = (typeof BILLING_TAB_KEYS)[number];

export function BillingManager({
  store,
  slipDesign,
  templates,
  initialTab,
}: BillingManagerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useAdminTab<BillingTabKey>(
    BILLING_TAB_KEYS,
    'designer',
    initialTab
  );
  const activeTpl = templates.find((t) => t.active) ?? templates[0];

  const [headerText, setHeaderText] = useState(activeTpl?.headerText ?? 'TAX INVOICE — STAR KEBAB');
  const [customSubheader, setCustomSubheader] = useState(slipDesign.customSubheader);
  const [footerText, setFooterText] = useState(
    activeTpl?.footerText ?? '100% Halal Certified • Carved Fresh Daily. Thanks!'
  );
  const [showAbn, setShowAbn] = useState(activeTpl?.showAbn ?? true);
  const [showGstLine, setShowGstLine] = useState(activeTpl?.showGstLine ?? true);
  const [paperWidthMm, setPaperWidthMm] = useState<'58' | '80'>(slipDesign.paperWidthMm);
  const [fontSize, setFontSize] = useState<'compact' | 'standard' | 'large'>(slipDesign.fontSize);
  const [showLogo, setShowLogo] = useState(slipDesign.showLogo);
  const [showCustomerDetails, setShowCustomerDetails] = useState(slipDesign.showCustomerDetails);
  const [showItemModifiers, setShowItemModifiers] = useState(slipDesign.showItemModifiers);
  const [showOrderNotes, setShowOrderNotes] = useState(slipDesign.showOrderNotes);
  const [showKitchenCopyOption, setShowKitchenCopyOption] = useState(
    slipDesign.showKitchenCopyOption
  );
  const [autoCutEscPos, setAutoCutEscPos] = useState(slipDesign.autoCutEscPos);

  const [previewKind, setPreviewKind] = useState<'CUSTOMER' | 'KITCHEN'>('CUSTOMER');
  const [serialConnected, setSerialConnected] = useState(() => isSerialPrinterConnected());
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentDesign: ReceiptSlipDesignConfig = {
    paperWidthMm,
    fontSize,
    customSubheader,
    showLogo,
    showCustomerDetails,
    showItemModifiers,
    showOrderNotes,
    showKitchenCopyOption,
    autoCutEscPos,
  };

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveReceiptTemplateAction({
        headerText,
        footerText,
        showAbn,
        showGstLine,
        slipDesign: currentDesign,
      });
      if (!res.ok) {
        setFeedback({ kind: 'err', text: res.error.message });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: `Saved Slip Template v${res.data.version}. Updated immediately for all cashier terminals.`,
      });
      router.refresh();
    });
  }

  const sampleTotal = 3650;
  const sampleGst = calcInclusiveGst(sampleTotal, store.gstRatePct);

  function buildSamplePayload(): PrintableSlipPayload {
    return {
      slipKind: previewKind,
      store: {
        name: store.name,
        address: store.address,
        phone: store.phone,
        abn: store.abn,
        gstRatePct: store.gstRatePct,
      },
      template: {
        headerText,
        footerText,
        showAbn,
        showGstLine,
      },
      design: currentDesign,
      order: {
        number: '#SK-0042',
        fulfilment: 'PICKUP',
        createdAtLabel: new Date().toLocaleString('en-AU', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
        customerName: 'Alex Smith',
        customerPhone: '0412 345 678',
        notes: 'Extra garlic sauce on the side',
        subtotalCents: sampleTotal,
        discountCents: 0,
        deliveryFeeCents: 0,
        surchargeCents: 0,
        gstCents: sampleGst,
        totalCents: sampleTotal,
        paymentStatus: 'PAID',
        items: [
          {
            quantity: 1,
            productName: 'Signature Lamb Kebab',
            variantName: 'Regular',
            lineTotalCents: 1450,
            modifiers: [{ optionName: 'Garlic Toum' }, { optionName: 'Tabbouleh' }],
          },
          {
            quantity: 1,
            productName: 'Spiced Lamb Pide',
            variantName: 'Large',
            lineTotalCents: 2200,
            notes: 'Cut into 8 slices',
          },
        ],
        payments: [
          {
            method: 'CASH',
            amountCents: sampleTotal,
            tenderedCents: 4000,
            changeCents: 350,
          },
        ],
      },
    };
  }

  async function handleConnectThermalPrinter() {
    setFeedback(null);
    try {
      const ok = await connectSerialThermalPrinter();
      if (ok) {
        setSerialConnected(true);
        setFeedback({ kind: 'ok', text: 'Thermal receipt printer connected and ready.' });
      }
    } catch {
      setFeedback({
        kind: 'err',
        text: 'Could not connect to a thermal printer. Check the USB cable and try again.',
      });
    }
  }

  async function handleDisconnectThermalPrinter() {
    await disconnectSerialThermalPrinter();
    setSerialConnected(false);
    setFeedback({ kind: 'ok', text: 'Thermal printer disconnected.' });
  }

  async function handleTestPrint() {
    setFeedback(null);
    const payload = buildSamplePayload();
    if (serialConnected) {
      try {
        const printed = await printViaSerialThermalPrinter(payload);
        if (printed) {
          setFeedback({ kind: 'ok', text: 'Test slip sent directly to your thermal printer.' });
          return;
        }
      } catch {
        setFeedback({
          kind: 'err',
          text: 'Direct thermal print failed. Opening standard printer dialog instead.',
        });
      }
    }
    printSlipViaBrowserPrinter(payload);
  }

  const tabs: AdminSubTabItem[] = [
    {
      key: 'designer',
      label: 'Slip Designer & Live Preview',
      description:
        'Design customer receipts & kitchen slips, choose 58mm/80mm paper width, and test-print to connected printers.',
      icon: Printer,
      badge: activeTpl ? `v${activeTpl.version}` : undefined,
      badgeTone: 'ok',
    },
    {
      key: 'history',
      label: 'Version History',
      description: 'Inspect archived and active tax invoice template versions.',
      icon: History,
      badge: templates.length,
    },
  ];

  const previewTextSize =
    fontSize === 'compact' ? 'text-[10px]' : fontSize === 'large' ? 'text-[13px]' : 'text-xs';

  return (
    <div className="space-y-6">
      <AdminSubTabs
        tabs={tabs}
        activeTab={activeTab}
        onChange={(key) => setActiveTab(key as BillingTabKey)}
        ariaLabel="Bill and receipt customization tabs"
      />

      {activeTab === 'designer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Editor Form */}
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleSave}
              className="rounded-2xl border border-border-warm bg-white p-6 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm pb-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-char flex items-center gap-2">
                    <ReceiptText className="h-5 w-5 text-ember" /> Order Slip &amp; Receipt Designer
                  </h2>
                  <p className="text-xs text-smoke mt-0.5">
                    Design the exact slip layout used by cashiers in the Till portal for thermal &amp;
                    standard receipt printers.
                  </p>
                </div>
                {activeTpl && (
                  <span className="rounded-full bg-saffron/25 px-3 py-1 font-mono text-xs font-bold text-char">
                    v{activeTpl.version} Active
                  </span>
                )}
              </div>

              {feedback && (
                <div
                  role="alert"
                  className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold border ${
                    feedback.kind === 'ok'
                      ? 'bg-herb/10 border-herb/30 text-herb'
                      : 'bg-chilli/10 border-chilli/30 text-chilli'
                  }`}
                >
                  {feedback.kind === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Paper Width & Font Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                    Thermal Paper Width
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['80', '58'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setPaperWidthMm(w)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          paperWidthMm === w
                            ? 'border-ember bg-ember/10 text-ember'
                            : 'border-border-warm bg-cream/40 text-char hover:bg-cream'
                        }`}
                      >
                        {w}mm Thermal
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                    Slip Text Size
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['compact', 'standard', 'large'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontSize(sz)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-bold capitalize transition cursor-pointer ${
                          fontSize === sz
                            ? 'border-ember bg-ember/10 text-ember'
                            : 'border-border-warm bg-cream/40 text-char hover:bg-cream'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                    Slip Header Title *
                  </label>
                  <input
                    type="text"
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    placeholder="TAX INVOICE — STAR KEBAB"
                    className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:outline-none focus:ring-2 focus:ring-ember"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                    Subheader Tagline
                  </label>
                  <input
                    type="text"
                    value={customSubheader}
                    onChange={(e) => setCustomSubheader(e.target.value)}
                    placeholder="100% Halal Certified · Carved Fresh Daily"
                    className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:outline-none focus:ring-2 focus:ring-ember"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-smoke mb-1.5">
                  Footer / Thank You Message *
                </label>
                <textarea
                  rows={3}
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder="100% Halal Certified • Carved Fresh Daily."
                  className="w-full rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 text-sm text-char focus:outline-none focus:ring-2 focus:ring-ember"
                />
              </div>

              {/* Visibility & Printer Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    label: 'Show Store Logo',
                    desc: 'Print monochrome brand mark at top',
                    checked: showLogo,
                    set: setShowLogo,
                  },
                  {
                    label: 'Display Business ABN',
                    desc: 'Required on AU tax invoices',
                    checked: showAbn,
                    set: setShowAbn,
                  },
                  {
                    label: 'Show GST Inclusive Line',
                    desc: 'ATO GST breakdown on total',
                    checked: showGstLine,
                    set: setShowGstLine,
                  },
                  {
                    label: 'Show Customer Details',
                    desc: 'Name, phone & delivery address',
                    checked: showCustomerDetails,
                    set: setShowCustomerDetails,
                  },
                  {
                    label: 'Show Item Modifiers',
                    desc: 'Sauces, salads & extras per item',
                    checked: showItemModifiers,
                    set: setShowItemModifiers,
                  },
                  {
                    label: 'Show Order & Item Notes',
                    desc: 'Special preparation instructions',
                    checked: showOrderNotes,
                    set: setShowOrderNotes,
                  },
                  {
                    label: 'Allow Kitchen Slip Print',
                    desc: 'Cashiers can also print kitchen copy',
                    checked: showKitchenCopyOption,
                    set: setShowKitchenCopyOption,
                  },
                  {
                    label: 'Auto-Cut Thermal Paper',
                    desc: 'Send ESC/POS paper cut after print',
                    checked: autoCutEscPos,
                    set: setAutoCutEscPos,
                  },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-3 rounded-xl border border-border-warm bg-cream/40 px-3.5 py-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="h-4 w-4 accent-ember shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-char">{opt.label}</p>
                      <p className="text-[11px] text-smoke truncate">{opt.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-[46px] rounded-xl bg-ember hover:bg-ember-dark disabled:opacity-60 px-6 py-2.5 text-sm font-bold text-cream shadow-sm transition cursor-pointer"
                >
                  {isPending ? 'Saving Slip Design…' : 'Save & Publish Slip Design'}
                </button>

                <button
                  type="button"
                  onClick={handleTestPrint}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-border-warm bg-white hover:bg-cream px-4 py-2.5 text-sm font-bold text-char transition cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-ember" />
                  Print Test Slip
                </button>

                {isWebSerialSupported() &&
                  (serialConnected ? (
                    <button
                      type="button"
                      onClick={handleDisconnectThermalPrinter}
                      className="min-h-[46px] inline-flex items-center gap-1.5 rounded-xl border border-herb/40 bg-herb/10 px-4 py-2.5 text-xs font-bold text-herb cursor-pointer"
                    >
                      <Unplug className="h-3.5 w-3.5" /> Thermal Printer Connected
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConnectThermalPrinter}
                      className="min-h-[46px] inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-4 py-2.5 text-xs font-bold text-char hover:border-ember cursor-pointer"
                    >
                      <Usb className="h-3.5 w-3.5 text-ember" /> Connect USB Thermal Printer
                    </button>
                  ))}
              </div>
            </form>
          </div>

          {/* Live Thermal Slip Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border-warm bg-char p-6 text-cream sticky top-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-saffron">
                  <Printer className="h-4 w-4" /> Live {paperWidthMm}mm Slip Preview
                </span>
                <div className="flex items-center gap-1 rounded-lg bg-char-soft p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewKind('CUSTOMER')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      previewKind === 'CUSTOMER' ? 'bg-saffron text-char' : 'text-cream/70'
                    }`}
                  >
                    Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewKind('KITCHEN')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      previewKind === 'KITCHEN' ? 'bg-saffron text-char' : 'text-cream/70'
                    }`}
                  >
                    Kitchen
                  </button>
                </div>
              </div>

              <div
                className={`mx-auto rounded-xl bg-white p-5 text-char font-mono ${previewTextSize} shadow-xl space-y-3 transition-all ${
                  paperWidthMm === '58' ? 'max-w-[240px]' : 'max-w-[310px]'
                }`}
              >
                <div className="text-center border-b border-dashed border-char/30 pb-3 space-y-1">
                  {showLogo && previewKind === 'CUSTOMER' && (
                    <Image
                      src="/images/logo-transparent.png"
                      alt={store.name}
                      width={72}
                      height={47}
                      className="mx-auto h-10 w-auto object-contain grayscale contrast-125"
                    />
                  )}
                  <p className="font-extrabold text-sm uppercase">
                    {previewKind === 'KITCHEN'
                      ? 'KITCHEN ORDER SLIP'
                      : headerText || 'TAX INVOICE'}
                  </p>
                  <p className="font-bold">{store.name}</p>
                  {previewKind === 'CUSTOMER' && customSubheader && (
                    <p className="text-[10px] text-smoke">{customSubheader}</p>
                  )}
                  {previewKind === 'CUSTOMER' && (
                    <>
                      <p className="text-[10px] text-smoke">{store.address}</p>
                      <p className="text-[10px] text-smoke">{store.phone}</p>
                      {showAbn && store.abn && (
                        <p className="text-[10px] font-semibold">ABN: {store.abn}</p>
                      )}
                    </>
                  )}
                </div>

                <div className="space-y-0.5 text-[11px] border-b border-dashed border-char/30 pb-2">
                  <div className="flex justify-between font-bold">
                    <span>Order #SK-0042</span>
                    <span>PICKUP</span>
                  </div>
                  {showCustomerDetails && (
                    <>
                      <p className="text-[10px] text-smoke">Customer: Alex Smith</p>
                      <p className="text-[10px] text-smoke">Phone: 0412 345 678</p>
                    </>
                  )}
                </div>

                <div className="space-y-2 border-b border-dashed border-char/30 pb-3">
                  <div>
                    <div className="flex justify-between font-bold">
                      <span>1× Signature Lamb Kebab (Reg)</span>
                      {previewKind === 'CUSTOMER' && <span>{formatAUD(1450)}</span>}
                    </div>
                    {showItemModifiers && (
                      <p className="text-[10px] text-smoke pl-2">+ Garlic Toum, Tabbouleh</p>
                    )}
                  </div>
                  <div>
                    <div className="flex justify-between font-bold">
                      <span>1× Spiced Lamb Pide (Lrg)</span>
                      {previewKind === 'CUSTOMER' && <span>{formatAUD(2200)}</span>}
                    </div>
                    {showOrderNotes && (
                      <p className="text-[10px] italic text-smoke pl-2">* Cut into 8 slices</p>
                    )}
                  </div>
                  {showOrderNotes && (
                    <p className="text-[10px] font-bold pt-1">
                      NOTE: Extra garlic sauce on the side
                    </p>
                  )}
                </div>

                {previewKind === 'CUSTOMER' && (
                  <>
                    <div className="space-y-1 border-b border-dashed border-char/30 pb-3">
                      <div className="flex justify-between font-extrabold text-sm">
                        <span>TOTAL (AUD)</span>
                        <span>{formatAUD(sampleTotal)}</span>
                      </div>
                      {showGstLine && store.gstRegistered && (
                        <div className="flex justify-between text-[11px] text-smoke">
                          <span>Includes GST ({store.gstRatePct}%)</span>
                          <span>{formatAUD(sampleGst)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[11px]">
                        <span>Paid: CASH</span>
                        <span>$40.00 (Chg $3.50)</span>
                      </div>
                    </div>

                    <p className="text-center text-[10px] text-smoke leading-relaxed pt-1">
                      {footerText}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Version History */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-border-warm bg-white p-5 shadow-xs space-y-3">
          <h3 className="font-display text-lg font-bold uppercase tracking-wide text-char">
            Template Version History
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border-warm text-smoke uppercase">
                  <th className="py-2 pr-3">Ver</th>
                  <th className="py-2 pr-3">Header</th>
                  <th className="py-2 pr-3">Flags</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-warm/60">
                {templates.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3 font-mono font-bold">v{t.version}</td>
                    <td className="py-2 pr-3 font-medium text-char">{t.headerText}</td>
                    <td className="py-2 pr-3 text-smoke">
                      {t.showAbn ? 'ABN ' : ''}
                      {t.showGstLine ? 'GST' : ''}
                    </td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          t.active ? 'bg-herb/15 text-herb' : 'bg-cream-deep text-smoke'
                        }`}
                      >
                        {t.active ? 'Active' : 'Archived'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
