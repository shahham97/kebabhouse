import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const mockOrderFindUnique = vi.fn();
const mockPaymentCreate = vi.fn();
const mockPaymentFindUnique = vi.fn();
const mockPaymentUpdateMany = vi.fn();
const mockFinancialTxnCreate = vi.fn();
const mockOrderCreate = vi.fn();
const mockOrderUpdateMany = vi.fn();
const mockOrderFindUniqueOrThrow = vi.fn();
const mockStatusHistoryCreate = vi.fn();
const mockStationTicketUpsert = vi.fn();
const mockStationTicketCount = vi.fn();
const mockOrderItemFindMany = vi.fn();
const mockOrderItemUpdateMany = vi.fn();
const mockReserveStock = vi.fn();
const mockPublishRealtime = vi.fn();
const mockNotifyOrder = vi.fn();

const txMock = {
  store: {
    findUniqueOrThrow: vi.fn().mockResolvedValue({
      id: 'store_1',
      timezone: 'Australia/Sydney',
      onlinePaused: false,
      defaultStationId: 'st_grill',
      cardSurchargeBps: 150,
      gstRatePct: 10,
      gstRegistered: true,
    }),
  },
  deliveryZone: {
    findMany: vi.fn().mockResolvedValue([
      { id: 'dz_1', name: 'Newtown', postcodes: '2042,2000', feeCents: 500, travelMinutes: 15, active: true },
    ]),
  },
  variant: {
    findMany: vi.fn().mockResolvedValue([
      {
        id: 'var_kebab',
        productId: 'prod_kebab',
        name: 'Regular',
        priceCents: 1600,
        prepMinutes: 10,
        active: true,
        soldOut: false,
        comingSoon: false,
        stationId: 'st_grill',
        product: {
          id: 'prod_kebab',
          name: 'Charcoal Lamb Kebab',
          taxCode: 'GST',
          soldOut: false,
          stationId: 'st_grill',
          category: { defaultStationId: 'st_grill' },
        },
        recipeLines: [],
      },
    ]),
  },
  modifierOption: { findMany: vi.fn().mockResolvedValue([]) },
  station: {
    findMany: vi.fn().mockResolvedValue([
      { id: 'st_grill', name: 'Charcoal Grill', autoComplete: false },
    ]),
  },
  orderCounter: {
    upsert: vi.fn().mockResolvedValue({ seq: 7 }),
  },
  order: {
    create: (...args: unknown[]) => mockOrderCreate(...args),
    updateMany: (...args: unknown[]) => mockOrderUpdateMany(...args),
    findUnique: (...args: unknown[]) => mockOrderFindUnique(...args),
    findUniqueOrThrow: (...args: unknown[]) => mockOrderFindUniqueOrThrow(...args),
    update: vi.fn(),
  },
  orderItem: {
    findMany: (...args: unknown[]) => mockOrderItemFindMany(...args),
    updateMany: (...args: unknown[]) => mockOrderItemUpdateMany(...args),
  },
  stationTicket: {
    upsert: (...args: unknown[]) => mockStationTicketUpsert(...args),
    count: (...args: unknown[]) => mockStationTicketCount(...args),
  },
  payment: {
    create: (...args: unknown[]) => mockPaymentCreate(...args),
    findUnique: (...args: unknown[]) => mockPaymentFindUnique(...args),
    updateMany: (...args: unknown[]) => mockPaymentUpdateMany(...args),
  },
  financialTransaction: {
    create: (...args: unknown[]) => mockFinancialTxnCreate(...args),
  },
  orderStatusHistory: {
    create: (...args: unknown[]) => mockStatusHistoryCreate(...args),
  },
  cashSession: {
    findFirst: vi.fn().mockResolvedValue(null),
  },
  loyaltyRule: {
    findFirst: vi.fn().mockResolvedValue(null),
  },
};

vi.mock('@/lib/db', () => ({
  db: {
    order: {
      findUnique: (...args: unknown[]) => mockOrderFindUnique(...args),
    },
    $transaction: async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock),
  },
}));

vi.mock('@/modules/inventory/service', () => ({
  reserveStockForOrder: (...args: unknown[]) => mockReserveStock(...args),
  releaseStockForOrder: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishRealtime: (...args: unknown[]) => mockPublishRealtime(...args),
}));

vi.mock('@/lib/notify', () => ({
  notifyOrder: (...args: unknown[]) => mockNotifyOrder(...args),
}));

import {
  confirmWebOrderPayment,
  createOrder,
  recordTillPayment,
} from '@/modules/orders/service';

describe('Order Service — COD, PayPal & Cash Collection Lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates a CASH_ON_DELIVERY web order with $0 card surcharge, UNPAID status, PENDING CASH intent, and sends straight to IN_KITCHEN', async () => {
    mockOrderFindUnique.mockResolvedValue(null);
    mockOrderCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_cod_1',
      ...data,
      items: [],
      tickets: [],
    }));
    mockOrderItemFindMany.mockResolvedValue([{ stationId: 'st_grill' }]);
    mockStationTicketUpsert.mockResolvedValue({ id: 'tk_1' });
    mockStationTicketCount.mockResolvedValue(1);
    mockOrderFindUniqueOrThrow.mockResolvedValue({
      id: 'ord_cod_1',
      publicId: 'ord_pub_cod',
      storeId: 'store_1',
      status: 'IN_KITCHEN',
      paymentStatus: 'UNPAID',
      surchargeCents: 0,
      totalCents: 2100,
    });

    const created = await createOrder({
      storeId: 'store_1',
      channel: 'WEB',
      fulfilment: 'DELIVERY',
      timing: 'ASAP',
      customerName: 'Alex Smith',
      customerPhone: '0412000111',
      customerEmail: 'alex@example.com.au',
      deliveryAddress: '10 King St',
      deliverySuburb: 'Newtown',
      deliveryPostcode: '2042',
      idempotencyKey: 'idem_cod_0001',
      paymentMode: 'CASH_ON_DELIVERY',
      items: [{ variantId: 'var_kebab', quantity: 1 }],
    });

    // 1. Order sent straight to IN_KITCHEN with UNPAID paymentStatus and 0 card surcharge
    expect(mockOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'IN_KITCHEN',
          paymentStatus: 'UNPAID',
          surchargeCents: 0,
          totalCents: 2100, // 1600 kebab + 500 delivery, $0 card surcharge
        }),
      })
    );

    // 2. Records a CASH pending intent row
    expect(mockPaymentCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        orderId: 'ord_cod_1',
        method: 'CASH',
        status: 'PENDING',
        amountCents: 2100,
        reference: 'CASH_ON_DELIVERY',
        idempotencyKey: 'cod_intent_idem_cod_0001',
      }),
    });

    // 3. Immediately reserves stock, creates station tickets, and publishes realtime to Till/KDS
    expect(mockReserveStock).toHaveBeenCalledTimes(1);
    expect(mockStationTicketUpsert).toHaveBeenCalledTimes(1);
    expect(mockPublishRealtime).toHaveBeenCalledWith(
      'store:store_1:till',
      'order.created',
      expect.objectContaining({ orderId: 'ord_cod_1', status: 'IN_KITCHEN' })
    );
    expect(created.status).toBe('IN_KITCHEN');
  });

  it('confirms a PayPal web order with method PAYPAL, providerRef, and transitions PENDING_PAYMENT -> IN_KITCHEN', async () => {
    mockOrderFindUnique.mockResolvedValue({
      id: 'ord_pp_1',
      publicId: 'ord_pub_pp',
      number: '#SK-0008',
      storeId: 'store_1',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      timing: 'ASAP',
      releaseAt: new Date(Date.now() - 1000),
      totalCents: 2132,
      items: [{ variantId: 'var_kebab', quantity: 1, modifiersJson: [] }],
    });
    mockPaymentFindUnique.mockResolvedValue(null);
    mockOrderUpdateMany.mockResolvedValue({ count: 1 });
    mockOrderItemFindMany.mockResolvedValue([{ stationId: 'st_grill' }]);
    mockStationTicketUpsert.mockResolvedValue({ id: 'tk_pp_1' });
    mockStationTicketCount.mockResolvedValue(1);
    mockOrderFindUniqueOrThrow.mockResolvedValue({
      id: 'ord_pp_1',
      publicId: 'ord_pub_pp',
      storeId: 'store_1',
      status: 'IN_KITCHEN',
      paymentStatus: 'PAID',
    });

    const result = await confirmWebOrderPayment({
      orderId: 'ord_pp_1',
      amountCents: 2132,
      method: 'PAYPAL',
      providerRef: 'CAP_PAYPAL_999',
      actorName: 'PayPal Checkout',
      idempotencyKey: 'paypal:CAP_PAYPAL_999',
    });

    expect(mockPaymentCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        orderId: 'ord_pp_1',
        method: 'PAYPAL',
        reference: 'CAP_PAYPAL_999',
        status: 'SUCCEEDED',
        idempotencyKey: 'paypal:CAP_PAYPAL_999',
      }),
    });
    expect(mockFinancialTxnCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        method: 'PAYPAL',
        amountCents: 2132,
      }),
    });
    expect(result.paymentStatus).toBe('PAID');
    expect(result.status).toBe('IN_KITCHEN');
  });

  it('settles any PENDING CASH intent row when staff marks cash collected via recordTillPayment', async () => {
    mockPaymentFindUnique.mockResolvedValue(null);
    mockOrderFindUniqueOrThrow
      .mockResolvedValueOnce({
        id: 'ord_cod_1',
        storeId: 'store_1',
        number: '#SK-0007',
        status: 'OUT_FOR_DELIVERY',
        fulfilment: 'DELIVERY',
        paymentStatus: 'UNPAID',
        totalCents: 2100,
        amountPaidCents: 0,
      })
      // tryCompleteOrder lookup
      .mockResolvedValueOnce({
        id: 'ord_cod_1',
        storeId: 'store_1',
        fulfilment: 'DELIVERY',
        status: 'OUT_FOR_DELIVERY',
        paymentStatus: 'PAID',
        customerId: null,
        subtotalCents: 1600,
        discountCents: 0,
      })
      // final return
      .mockResolvedValueOnce({
        id: 'ord_cod_1',
        storeId: 'store_1',
        status: 'COMPLETED',
        paymentStatus: 'PAID',
        amountPaidCents: 2100,
        totalCents: 2100,
        payments: [],
      });

    mockOrderUpdateMany.mockResolvedValue({ count: 1 });
    mockPaymentCreate.mockResolvedValue({ id: 'pay_settled_1' });

    await recordTillPayment({
      orderId: 'ord_cod_1',
      method: 'CASH',
      amountCents: 2100,
      tenderedCents: 2100,
      reference: 'Cash collected on handover',
      idempotencyKey: 'cod_collect_1',
      actorId: 'staff_1',
      actorName: 'Sam Driver',
    });

    expect(mockPaymentUpdateMany).toHaveBeenCalledWith({
      where: { orderId: 'ord_cod_1', method: 'CASH', status: 'PENDING' },
      data: { status: 'SETTLED' },
    });
  });
});
