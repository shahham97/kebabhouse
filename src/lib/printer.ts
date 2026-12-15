import { formatAUD } from './money';
import type { ReceiptSlipDesignConfig } from './store-config';

export interface PrintableOrderItem {
  quantity: number;
  productName: string;
  variantName: string;
  lineTotalCents: number;
  notes?: string;
  modifiers?: Array<{ optionName: string; priceDeltaCents?: number }>;
}

export interface PrintableOrderPayment {
  method: string;
  amountCents: number;
  tenderedCents?: number | null;
  changeCents?: number | null;
}

export interface PrintableSlipPayload {
  slipKind: 'CUSTOMER' | 'KITCHEN';
  store: {
    name: string;
    address: string;
    phone: string;
    abn: string;
    gstRatePct?: number;
  };
  template: {
    headerText: string;
    footerText: string;
    showAbn: boolean;
    showGstLine: boolean;
  };
  design: ReceiptSlipDesignConfig;
  order: {
    number: string;
    fulfilment: string;
    tableNumber?: string | null;
    channel?: string;
    createdAtLabel: string;
    customerName?: string;
    customerPhone?: string;
    deliveryAddress?: string | null;
    notes?: string;
    subtotalCents: number;
    discountCents: number;
    deliveryFeeCents: number;
    surchargeCents: number;
    gstCents: number;
    totalCents: number;
    paymentStatus: string;
    items: PrintableOrderItem[];
    payments?: PrintableOrderPayment[];
  };
}

// ============================================================
// ESC/POS BINARY RECEIPT GENERATOR (58mm & 80mm Thermal Printers)
// ============================================================

const ESC = 0x1b;
const GS = 0x1d;

function encodeAsciiLine(text: string): number[] {
  const clean = text
    .replace(/[•·]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[×]/g, 'x')
    .replace(/[^\x20-\x7e]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    out.push(clean.charCodeAt(i));
  }
  out.push(0x0a); // LF
  return out;
}

function padTwoCol(left: string, right: string, width: number): string {
  const r = right.trim();
  const maxLeft = Math.max(4, width - r.length - 1);
  const l = left.length > maxLeft ? `${left.slice(0, maxLeft - 1)}.` : left;
  const spaces = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(spaces)}${r}`;
}

function wrapText(text: string, width: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= width) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates standard ESC/POS command bytes compatible with 58mm & 80mm
 * thermal receipt printers (Epson, Star, Bixolon, generic USB/Serial).
 */
export function buildEscPosReceiptBytes(payload: PrintableSlipPayload): Uint8Array {
  const { store, template, design, order, slipKind } = payload;
  const cols = design.paperWidthMm === '58' ? 32 : 42;
  const divider = '-'.repeat(cols);
  const bytes: number[] = [];

  const push = (...vals: number[]) => bytes.push(...vals);
  const line = (text = '') => push(...encodeAsciiLine(text));
  const alignCenter = () => push(ESC, 0x61, 0x01);
  const alignLeft = () => push(ESC, 0x61, 0x00);
  const boldOn = () => push(ESC, 0x45, 0x01);
  const boldOff = () => push(ESC, 0x45, 0x00);
  const doubleSizeOn = () => push(GS, 0x21, 0x11);
  const normalSize = () => push(GS, 0x21, 0x00);

  // Initialize printer
  push(ESC, 0x40);

  // Header
  alignCenter();
  boldOn();
  doubleSizeOn();
  line(slipKind === 'KITCHEN' ? 'KITCHEN SLIP' : store.name.toUpperCase());
  normalSize();
  if (slipKind === 'CUSTOMER') {
    line(template.headerText || 'TAX INVOICE');
    boldOff();
    if (design.customSubheader) {
      for (const l of wrapText(design.customSubheader, cols)) line(l);
    }
    if (store.address) {
      for (const l of wrapText(store.address, cols)) line(l);
    }
    if (store.phone) line(store.phone);
    if (template.showAbn && store.abn) line(`ABN: ${store.abn}`);
  } else {
    boldOff();
    line(store.name);
  }

  alignLeft();
  line(divider);

  // Order metadata
  boldOn();
  line(
    padTwoCol(
      `Order ${order.number}`,
      `${order.fulfilment.replaceAll('_', ' ')}${order.tableNumber ? ` T${order.tableNumber}` : ''}`,
      cols
    )
  );
  boldOff();
  line(order.createdAtLabel);

  if (design.showCustomerDetails && order.customerName) {
    line(`Customer: ${order.customerName}`);
    if (order.customerPhone) line(`Phone: ${order.customerPhone}`);
    if (order.deliveryAddress) {
      for (const l of wrapText(`Addr: ${order.deliveryAddress}`, cols)) line(l);
    }
  }
  line(divider);

  // Line items
  for (const item of order.items) {
    const label = `${item.quantity}x ${item.productName}${item.variantName ? ` (${item.variantName})` : ''}`;
    if (slipKind === 'KITCHEN') {
      boldOn();
      for (const l of wrapText(label, cols)) line(l);
      boldOff();
    } else {
      line(padTwoCol(label, formatAUD(item.lineTotalCents), cols));
    }

    if (design.showItemModifiers && item.modifiers && item.modifiers.length > 0) {
      const modStr = item.modifiers.map((m) => m.optionName).join(', ');
      for (const l of wrapText(`  + ${modStr}`, cols)) line(l);
    }
    if (design.showOrderNotes && item.notes?.trim()) {
      for (const l of wrapText(`  * ${item.notes.trim()}`, cols)) line(l);
    }
  }

  if (design.showOrderNotes && order.notes?.trim()) {
    line(divider);
    boldOn();
    for (const l of wrapText(`NOTE: ${order.notes.trim()}`, cols)) line(l);
    boldOff();
  }

  // Totals & payment (customer receipt only)
  if (slipKind === 'CUSTOMER') {
    line(divider);
    line(padTwoCol('Subtotal', formatAUD(order.subtotalCents), cols));
    if (order.discountCents > 0) {
      line(padTwoCol('Discount', `-${formatAUD(order.discountCents)}`, cols));
    }
    if (order.deliveryFeeCents > 0) {
      line(padTwoCol('Delivery', formatAUD(order.deliveryFeeCents), cols));
    }
    if (order.surchargeCents > 0) {
      line(padTwoCol('Card Surcharge', formatAUD(order.surchargeCents), cols));
    }
    boldOn();
    line(padTwoCol('TOTAL (AUD)', formatAUD(order.totalCents), cols));
    boldOff();

    if (template.showGstLine) {
      line(padTwoCol(`Includes GST (${store.gstRatePct ?? 10}%)`, formatAUD(order.gstCents), cols));
    }

    if (order.payments && order.payments.length > 0) {
      line(divider);
      for (const p of order.payments) {
        line(padTwoCol(`Paid (${p.method})`, formatAUD(p.amountCents), cols));
        if (typeof p.changeCents === 'number' && p.changeCents > 0) {
          line(padTwoCol('Change', formatAUD(p.changeCents), cols));
        }
      }
    } else {
      line(divider);
      line(padTwoCol('Payment', order.paymentStatus.replaceAll('_', ' '), cols));
    }

    if (template.footerText) {
      line(divider);
      alignCenter();
      for (const l of wrapText(template.footerText, cols)) line(l);
    }
  }

  // Feed paper & optional ESC/POS partial cut
  line();
  line();
  line();
  if (design.autoCutEscPos) {
    push(GS, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(bytes);
}

// ============================================================
// WEB SERIAL API CONNECTION (Direct USB / Serial Thermal Printers)
// ============================================================

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorWithSerial {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
}

let activeSerialPort: SerialPortLike | null = null;

export function isWebSerialSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as unknown as NavigatorWithSerial).serial);
}

export function isSerialPrinterConnected(): boolean {
  return activeSerialPort !== null;
}

export async function connectSerialThermalPrinter(baudRate = 9600): Promise<boolean> {
  if (!isWebSerialSupported()) return false;
  const serial = (navigator as unknown as NavigatorWithSerial).serial!;
  const port = await serial.requestPort();
  await port.open({ baudRate });
  activeSerialPort = port;
  return true;
}

export async function disconnectSerialThermalPrinter(): Promise<void> {
  if (!activeSerialPort) return;
  try {
    await activeSerialPort.close();
  } catch {
    // ignore already closed
  } finally {
    activeSerialPort = null;
  }
}

export async function printViaSerialThermalPrinter(payload: PrintableSlipPayload): Promise<boolean> {
  if (!activeSerialPort || !activeSerialPort.writable) {
    return false;
  }
  const bytes = buildEscPosReceiptBytes(payload);
  const writer = activeSerialPort.writable.getWriter();
  try {
    await writer.write(bytes);
    return true;
  } finally {
    writer.releaseLock();
  }
}

// ============================================================
// ISOLATED THERMAL PRINT IFRAME (Works with ANY OS / Network / USB Printer)
// ============================================================

function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printSlipViaBrowserPrinter(payload: PrintableSlipPayload): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const { store, template, design, order, slipKind } = payload;
  const widthMm = design.paperWidthMm === '58' ? '58mm' : '80mm';
  const baseFontPx =
    design.fontSize === 'compact' ? '10px' : design.fontSize === 'large' ? '13px' : '11.5px';

  const itemsHtml = order.items
    .map((item) => {
      const modsHtml =
        design.showItemModifiers && item.modifiers && item.modifiers.length > 0
          ? `<div class="sub">+ ${escapeHtml(item.modifiers.map((m) => m.optionName).join(', '))}</div>`
          : '';
      const noteHtml =
        design.showOrderNotes && item.notes?.trim()
          ? `<div class="note">* ${escapeHtml(item.notes.trim())}</div>`
          : '';
      return `
        <div class="item">
          <div class="row">
            <span class="bold">${item.quantity}x ${escapeHtml(item.productName)} (${escapeHtml(item.variantName)})</span>
            ${slipKind === 'CUSTOMER' ? `<span class="num">${escapeHtml(formatAUD(item.lineTotalCents))}</span>` : ''}
          </div>
          ${modsHtml}
          ${noteHtml}
        </div>`;
    })
    .join('');

  const paymentsHtml =
    slipKind === 'CUSTOMER' && order.payments && order.payments.length > 0
      ? `<div class="section">
          ${order.payments
            .map(
              (p) => `
              <div class="row">
                <span>Paid (${escapeHtml(p.method)})</span>
                <span class="num">${escapeHtml(formatAUD(p.amountCents))}</span>
              </div>
              ${
                typeof p.changeCents === 'number' && p.changeCents > 0
                  ? `<div class="row sub"><span>Change</span><span class="num">${escapeHtml(formatAUD(p.changeCents))}</span></div>`
                  : ''
              }`
            )
            .join('')}
        </div>`
      : '';

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Order ${escapeHtml(order.number)}</title>
<style>
  @page { size: ${widthMm} auto; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 4mm 3mm;
    width: ${widthMm};
    font-family: 'Courier New', Courier, monospace;
    font-size: ${baseFontPx};
    line-height: 1.35;
    color: #000;
    background: #fff;
  }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .title { font-size: 1.25em; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
  .section { border-bottom: 1px dashed #000; padding: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .num { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .sub { font-size: 0.9em; padding-left: 6px; }
  .note { font-size: 0.9em; font-style: italic; padding-left: 6px; }
  .item { margin-bottom: 5px; }
  .total { font-size: 1.2em; font-weight: 800; margin-top: 3px; }
  .logo { max-width: 90px; max-height: 52px; margin: 0 auto 4px; display: block; filter: grayscale(100%) contrast(140%); }
</style>
</head>
<body>
  <div class="section center">
    ${design.showLogo && slipKind === 'CUSTOMER' ? `<img src="${window.location.origin}/images/logo-transparent.png" alt="" class="logo" />` : ''}
    <div class="title">${escapeHtml(slipKind === 'KITCHEN' ? 'KITCHEN ORDER SLIP' : template.headerText || 'TAX INVOICE')}</div>
    <div class="bold">${escapeHtml(store.name)}</div>
    ${slipKind === 'CUSTOMER' && design.customSubheader ? `<div>${escapeHtml(design.customSubheader)}</div>` : ''}
    ${slipKind === 'CUSTOMER' ? `<div>${escapeHtml(store.address)}</div><div>${escapeHtml(store.phone)}</div>` : ''}
    ${slipKind === 'CUSTOMER' && template.showAbn && store.abn ? `<div class="bold">ABN: ${escapeHtml(store.abn)}</div>` : ''}
  </div>

  <div class="section">
    <div class="row bold">
      <span>Order ${escapeHtml(order.number)}</span>
      <span>${escapeHtml(order.fulfilment.replaceAll('_', ' '))}${order.tableNumber ? ` · T${escapeHtml(order.tableNumber)}` : ''}</span>
    </div>
    <div>${escapeHtml(order.createdAtLabel)}</div>
    ${
      design.showCustomerDetails && order.customerName
        ? `<div>Customer: ${escapeHtml(order.customerName)}</div>
           ${order.customerPhone ? `<div>Phone: ${escapeHtml(order.customerPhone)}</div>` : ''}
           ${order.deliveryAddress ? `<div>Addr: ${escapeHtml(order.deliveryAddress)}</div>` : ''}`
        : ''
    }
  </div>

  <div class="section">
    ${itemsHtml}
    ${design.showOrderNotes && order.notes?.trim() ? `<div class="bold" style="margin-top:6px;">ORDER NOTE: ${escapeHtml(order.notes.trim())}</div>` : ''}
  </div>

  ${
    slipKind === 'CUSTOMER'
      ? `<div class="section">
          <div class="row"><span>Subtotal</span><span class="num">${escapeHtml(formatAUD(order.subtotalCents))}</span></div>
          ${order.discountCents > 0 ? `<div class="row"><span>Discount</span><span class="num">-${escapeHtml(formatAUD(order.discountCents))}</span></div>` : ''}
          ${order.deliveryFeeCents > 0 ? `<div class="row"><span>Delivery</span><span class="num">${escapeHtml(formatAUD(order.deliveryFeeCents))}</span></div>` : ''}
          ${order.surchargeCents > 0 ? `<div class="row"><span>Card Surcharge</span><span class="num">${escapeHtml(formatAUD(order.surchargeCents))}</span></div>` : ''}
          <div class="row total"><span>TOTAL (AUD)</span><span class="num">${escapeHtml(formatAUD(order.totalCents))}</span></div>
          ${template.showGstLine ? `<div class="row sub"><span>Includes GST (${store.gstRatePct ?? 10}%)</span><span class="num">${escapeHtml(formatAUD(order.gstCents))}</span></div>` : ''}
        </div>
        ${paymentsHtml}
        ${template.footerText ? `<div class="center" style="padding-top:8px;">${escapeHtml(template.footerText)}</div>` : ''}`
      : ''
  }
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const trigger = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };

  window.setTimeout(trigger, 180);
}
