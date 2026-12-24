import { describe, it, expect } from 'vitest';
import { buildEscPosReceiptBytes, buildPrintableSlipHtml } from '@/lib/printer';
import { DEFAULT_SLIP_DESIGN } from '@/lib/store-config';

describe('Thermal Printer ESC/POS Slip Engine', () => {
  const samplePayload = {
    slipKind: 'CUSTOMER' as const,
    store: {
      name: 'Star Kebab House',
      address: 'Shop 9, 33 Hibberson Street, Gungahlin ACT 2912',
      phone: '(02) 5136 1143',
      abn: '51 824 753 556',
      gstRatePct: 10,
    },
    template: {
      headerText: 'TAX INVOICE',
      footerText: 'Thanks for dining with Star Kebab!',
      showAbn: true,
      showGstLine: true,
    },
    design: DEFAULT_SLIP_DESIGN,
    order: {
      number: '#SK-0105',
      fulfilment: 'PICKUP',
      createdAtLabel: '16 Dec, 2:15 pm',
      customerName: 'Alex Smith',
      customerPhone: '0412 345 678',
      notes: 'Extra garlic sauce',
      subtotalCents: 2500,
      discountCents: 0,
      deliveryFeeCents: 0,
      surchargeCents: 0,
      gstCents: 227,
      totalCents: 2500,
      paymentStatus: 'PAID',
      items: [
        {
          quantity: 1,
          productName: 'Lamb Doner Kebab',
          variantName: 'Large',
          lineTotalCents: 2500,
          modifiers: [{ optionName: 'Garlic Toum' }],
        },
      ],
      payments: [{ method: 'CASH', amountCents: 2500, tenderedCents: 3000, changeCents: 500 }],
    },
  };

  it('generates valid ESC/POS init, receipt text, and auto-cut bytes for customer slips', () => {
    const bytes = buildEscPosReceiptBytes(samplePayload);
    // ESC @ init sequence
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    // GS V B 0 partial cut at end
    expect(bytes.slice(-4)).toEqual(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('TAX INVOICE');
    expect(text).toContain('#SK-0105');
    expect(text).toContain('Lamb Doner Kebab');
    expect(text).toContain('Garlic Toum');
    expect(text).toContain('TOTAL (AUD)');
    expect(text).toContain('$25.00');
    expect(text).toContain('ABN: 51 824 753 556');
  });

  it('omits pricing and totals on kitchen slips and respects autoCutEscPos=false', () => {
    const bytes = buildEscPosReceiptBytes({
      ...samplePayload,
      slipKind: 'KITCHEN',
      design: { ...DEFAULT_SLIP_DESIGN, paperWidthMm: '58', autoCutEscPos: false },
    });
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('KITCHEN SLIP');
    expect(text).toContain('Lamb Doner Kebab');
    expect(text).not.toContain('TOTAL (AUD)');
    expect(bytes.slice(-4)).not.toEqual(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));
  });

  it('builds 80mm thermal print HTML with suppressed browser headers/footers and zero internal portal URLs', () => {
    const html = buildPrintableSlipHtml(samplePayload);
    expect(html).toContain('size: 80mm auto;');
    expect(html).toContain('margin: 0 !important;');
    expect(html).toContain('@bottom-left { content: none !important; }');
    expect(html).toContain('@bottom-right { content: none !important; }');
    expect(html).toContain('<title></title>');
    expect(html).toContain('width: 80mm;');
    expect(html).not.toMatch(/admin\.starkebabhouse\.com\.au/i);
    expect(html).not.toMatch(/\/till\b|\/admin\b|\/staff\b|\/station\b/i);
  });
});
