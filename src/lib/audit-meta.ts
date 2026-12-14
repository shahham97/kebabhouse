export type AuditCategory = 'danger' | 'create' | 'sensitive' | 'info';

export interface AuditClassification {
  category: AuditCategory;
  categoryLabel: string;
  taskSummary: string;
}

const SENSITIVE_FIELD_RE =
  /password|pin|secret|token|key|cipher|hash|authorization|credential/i;

/**
 * Recursively redact sensitive values before persisting or displaying audit metadata.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_FIELD_RE.test(k)) {
        out[k] = v ? '[REDACTED]' : '';
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

const ACTION_LABELS: Record<string, string> = {
  // Catalogue
  'admin.catalog.createCategory': 'Created menu category',
  'admin.catalog.updateCategory': 'Updated menu category',
  'admin.catalog.createProduct': 'Created menu product',
  'admin.catalog.updateProduct': 'Updated menu product',
  'admin.catalog.addVariant': 'Added product variant',
  'admin.catalog.updateVariant': 'Updated product variant',
  'admin.catalog.toggleProductActive': 'Toggled product active status',
  'admin.catalog.toggleVariantActive': 'Toggled variant active status',
  'admin.catalog.toggleProductSoldOut': 'Toggled product sold-out status',
  'admin.catalog.createModifierGroup': 'Created modifier group',
  'admin.catalog.updateModifierGroup': 'Updated modifier group',
  'admin.catalog.createModifierOption': 'Added modifier option / extra',
  'admin.catalog.updateModifierOption': 'Updated modifier option / price',
  'admin.catalog.toggleModifierOptionActive': 'Toggled modifier option active status',
  'admin.catalog.setProductModifierGroups': 'Updated product customization groups',
  'admin.catalog.assignModifierGroupToCategory': 'Assigned modifier group to category',

  // Deals & Coupons
  'admin.deals.createUpsellRule': 'Created paired item upsell deal',
  'admin.deals.updateUpsellRule': 'Updated paired item upsell deal',
  'admin.deals.toggleUpsellRule': 'Toggled paired item upsell deal',
  'admin.deals.deleteUpsellRule': 'Deleted paired item upsell deal',

  // Stations
  'admin.stations.create': 'Created kitchen station',
  'admin.stations.toggleAutoComplete': 'Toggled station auto-complete',

  // Inventory
  'admin.inventory.createItem': 'Added inventory item',
  'admin.inventory.updateItem': 'Updated inventory item',
  'admin.inventory.postAdjustment': 'Posted inventory stock adjustment',
  'admin.inventory.addRecipeLine': 'Added recipe ingredient line',

  // Purchasing
  'admin.purchasing.createVendor': 'Added supplier vendor',
  'admin.purchasing.createPO': 'Created purchase order',
  'admin.purchasing.receiveGoods': 'Received purchase order goods',

  // Deals & Coupons
  'admin.deals.createDeal': 'Created promotional deal',
  'admin.deals.toggleDeal': 'Toggled promotional deal status',
  'admin.deals.createCoupon': 'Created discount coupon',
  'admin.deals.toggleCoupon': 'Toggled discount coupon status',

  // Finance
  'admin.finance.createExpense': 'Recorded business expense',

  // Roles & Staff (Sensitive)
  'admin.roles.create': 'Created staff role',
  'admin.roles.updatePermissions': 'Updated role permissions & access control',
  'admin.staff.create': 'Created staff account',
  'admin.staff.toggleActive': 'Toggled staff account access',
  'admin.staff.updateCredentials': 'Updated staff credentials / password / PIN',

  // CMS & Settings
  'admin.cms.saveAnnouncement': 'Saved announcement banner',
  'admin.cms.saveNavItem': 'Saved navigation menu link',
  'admin.cms.deleteNavItem': 'Deleted navigation menu link',
  'admin.cms.updateHeroImage': 'Updated homepage hero image',
  'admin.settings.updateStore': 'Updated store & tax/surcharge settings',
  'admin.settings.savePaymentSettings': 'Updated payment gateway settings (Stripe / PayPal)',
  'admin.settings.updateFeatureConfig': 'Updated store feature & promo settings',
  'admin.settings.createDeliveryZone': 'Added delivery zone',
  'admin.billing.saveTemplate': 'Updated tax invoice / receipt template',
  'admin.audit.export': 'Downloaded audit trail export',

  // Auth & Security
  'staff.login': 'Staff signed in (email/password)',
  'staff.pin_login': 'Staff signed in (PIN)',
  'admin.pin_login': 'Admin signed in (PIN)',
  'staff.logout': 'Staff signed out',
  'admin.logout': 'Admin signed out',
  'security.login_failed': 'Failed login attempt (wrong email/password)',
  'security.pin_failed': 'Failed PIN login attempt',
  'security.device_locked': 'Device locked after 3 collective failed attempts',
  'admin.security.unlockDevice': 'Admin unlocked locked device',
  'admin.security.updatePin': 'Admin updated staff/account PIN',
  'admin.security.clearPin': 'Admin cleared staff/account PIN',

  // Till & Orders
  'till.order.create': 'Created POS order',
  'till.order.add_round': 'Added items to dine-in order',
  'till.order.take_payment': 'Recorded order payment',
  'till.order.mark_all_ready': 'Marked all kitchen tickets ready',
  'till.order.handoff': 'Handed off / completed order',
  'till.order.cancel': 'Cancelled order',
  'till.order.refund': 'Issued order refund',
  'till.product.toggle_86': 'Toggled product 86 / sold-out status',
  'till.cash.open': 'Opened cash register session',
  'till.cash.close': 'Closed cash register session',
  'till.cash.movement': 'Recorded cash drawer movement',
  'admin.orders.markCashCollected': 'Marked cash payment collected',

  // Kitchen
  'kitchen.ticket.set_status': 'Updated kitchen ticket status',
  'kitchen.ticket.recall': 'Recalled kitchen ticket to preparing',

  // Storefront
  'storefront.order.place': 'Placed online customer order',

  // Mail & Campaigns
  'admin.mail.replyThread': 'Replied to customer email inquiry',
  'admin.mail.startThread': 'Started customer email thread',
  'admin.mail.updateThreadStatus': 'Updated inquiry thread status',
  'admin.mail.markThreadRead': 'Marked inquiry thread read',
  'admin.mail.simulateInbound': 'Simulated inbound support email',
  'admin.mail.saveTemplate': 'Saved email template',
  'admin.mail.archiveTemplate': 'Archived email template',
  'admin.mail.sendCampaign': 'Sent promotional email campaign',
  'admin.mail.addSubscriber': 'Added email subscriber',
  'admin.mail.toggleSubscriber': 'Updated subscriber status',
  'admin.mail.syncSubscribers': 'Synced customers & orders into subscriber list',
  'admin.mail.saveSettings': 'Updated mail aliases & Resend API settings',
  'admin.mail.sendTestEmail': 'Sent test email from Mail Center',
};

const SENSITIVE_ACTIONS = new Set([
  'admin.settings.savePaymentSettings',
  'admin.mail.saveSettings',
  'admin.settings.updateStore',
  'admin.roles.updatePermissions',
  'admin.staff.updateCredentials',
  'admin.billing.saveTemplate',
  'admin.audit.export',
  'staff.login',
  'staff.pin_login',
  'admin.pin_login',
  'staff.logout',
  'admin.logout',
  'admin.security.unlockDevice',
  'admin.security.updatePin',
  'admin.security.clearPin',
  'till.cash.open',
  'till.cash.close',
  'till.cash.movement',
]);

function readAfterRecord(afterJson: unknown): Record<string, unknown> | null {
  if (!afterJson || typeof afterJson !== 'object' || Array.isArray(afterJson)) return null;
  const obj = afterJson as Record<string, unknown>;
  if (obj.result && typeof obj.result === 'object' && !Array.isArray(obj.result)) {
    return obj.result as Record<string, unknown>;
  }
  return obj;
}

/**
 * Deterministic audit event classifier:
 * - RED (danger): Disabled, deactivated, deleted, cancelled, refunded, or cleared items
 * - ORANGE (sensitive): All payment setting updates & sensitive security/credential/financial config changes
 * - GREEN (create): Any created/added product, variant, category, staff, role, deal, coupon, order, or re-enabled item
 * - INFO (info): Routine operational updates
 */
export function classifyAuditEvent(
  action: string,
  afterJson?: unknown,
  entity?: string
): AuditClassification {
  const lower = action.toLowerCase();
  const after = readAfterRecord(afterJson);

  // 0. Security lockouts & failed login attempts ALWAYS Danger (Red)
  if (
    action === 'security.device_locked' ||
    action === 'security.login_failed' ||
    action === 'security.pin_failed'
  ) {
    const label = ACTION_LABELS[action] ?? formatFallbackAction(action, entity);
    return {
      category: 'danger',
      categoryLabel: action === 'security.device_locked' ? 'Device Locked' : 'Failed Auth',
      taskSummary: enrichSummary(label, after),
    };
  }

  // 1. Payment settings & sensitive information ALWAYS Orange
  if (
    SENSITIVE_ACTIONS.has(action) ||
    lower.includes('payment') ||
    lower.includes('stripe') ||
    lower.includes('paypal') ||
    lower.includes('secret') ||
    lower.includes('credential') ||
    lower.includes('permission') ||
    lower.includes('password') ||
    lower.includes('pin')
  ) {
    // Exception: taking a regular order payment is still sensitive/orange (payment handling)
    const label = ACTION_LABELS[action] ?? formatFallbackAction(action, entity);
    return {
      category: 'sensitive',
      categoryLabel: 'Payment & Sensitive',
      taskSummary: enrichSummary(label, after),
    };
  }

  // 2. Deleted, disabled, cancelled, refunded, or toggled OFF -> Red
  const explicitlyDisabled =
    after?.active === false ||
    after?.visible === false ||
    after?.soldOut === true ||
    after?.deleted === true;

  if (
    explicitlyDisabled ||
    lower.includes('delete') ||
    lower.includes('remove') ||
    lower.includes('disable') ||
    lower.includes('cancel') ||
    lower.includes('refund') ||
    lower.includes('revoke')
  ) {
    let label = ACTION_LABELS[action] ?? formatFallbackAction(action, entity);
    if (action === 'admin.catalog.toggleProductActive' && after?.active === false) {
      label = 'Disabled menu product';
    } else if (action === 'admin.catalog.toggleVariantActive' && after?.active === false) {
      label = 'Disabled product variant';
    } else if (action === 'admin.deals.toggleDeal' && after?.active === false) {
      label = 'Disabled promotional deal';
    } else if (action === 'admin.deals.toggleCoupon' && after?.active === false) {
      label = 'Disabled discount coupon';
    } else if (action === 'admin.staff.toggleActive' && after?.active === false) {
      label = 'Disabled staff account';
    } else if (action === 'admin.catalog.toggleProductSoldOut' && after?.soldOut === true) {
      label = 'Marked product sold out (disabled)';
    }
    return {
      category: 'danger',
      categoryLabel: 'Disabled / Deleted',
      taskSummary: enrichSummary(label, after),
    };
  }

  // 3. Created, added, or re-enabled -> Green
  const explicitlyEnabled = after?.active === true && lower.includes('toggle');
  if (
    explicitlyEnabled ||
    lower.includes('create') ||
    lower.includes('.add') ||
    lower.includes('addvariant') ||
    lower.includes('addrecipe') ||
    lower.includes('place') ||
    lower.includes('receive')
  ) {
    let label = ACTION_LABELS[action] ?? formatFallbackAction(action, entity);
    if (action === 'admin.catalog.toggleProductActive' && after?.active === true) {
      label = 'Enabled menu product';
    } else if (action === 'admin.catalog.toggleVariantActive' && after?.active === true) {
      label = 'Enabled product variant';
    } else if (action === 'admin.deals.toggleDeal' && after?.active === true) {
      label = 'Enabled promotional deal';
    } else if (action === 'admin.deals.toggleCoupon' && after?.active === true) {
      label = 'Enabled discount coupon';
    } else if (action === 'admin.staff.toggleActive' && after?.active === true) {
      label = 'Enabled staff account';
    }
    return {
      category: 'create',
      categoryLabel: 'Created / Added',
      taskSummary: enrichSummary(label, after),
    };
  }

  // 4. Default routine update
  const label = ACTION_LABELS[action] ?? formatFallbackAction(action, entity);
  return {
    category: 'info',
    categoryLabel: 'Updated',
    taskSummary: enrichSummary(label, after),
  };
}

function formatFallbackAction(action: string, entity?: string): string {
  const cleaned = action
    .replace(/^(admin|till|kitchen|storefront|staff)\./i, '')
    .replace(/[._-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  const titled = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return entity ? `${titled} (${entity})` : titled;
}

function enrichSummary(baseLabel: string, after: Record<string, unknown> | null): string {
  if (!after) return baseLabel;
  const descriptor =
    (typeof after.name === 'string' && after.name) ||
    (typeof after.code === 'string' && after.code) ||
    (typeof after.number === 'string' && after.number) ||
    (typeof after.email === 'string' && after.email) ||
    '';
  if (descriptor) {
    return `${baseLabel}: ${descriptor}`;
  }
  return baseLabel;
}

/**
 * Extract role name persisted inside audit afterJson._meta.roleName (if present).
 */
export function extractStoredRoleName(afterJson: unknown): string | null {
  if (!afterJson || typeof afterJson !== 'object' || Array.isArray(afterJson)) return null;
  const meta = (afterJson as Record<string, unknown>)._meta;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const roleName = (meta as Record<string, unknown>).roleName;
  return typeof roleName === 'string' && roleName.trim() ? roleName.trim() : null;
}

/**
 * Extract account email persisted inside audit afterJson._meta.email or result.email (if present).
 */
export function extractStoredActorEmail(afterJson: unknown): string | null {
  if (!afterJson || typeof afterJson !== 'object' || Array.isArray(afterJson)) return null;
  const obj = afterJson as Record<string, unknown>;
  const meta = obj._meta;
  if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
    const email = (meta as Record<string, unknown>).email;
    if (typeof email === 'string' && email.trim()) return email.trim();
  }
  const result = obj.result;
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const email = (result as Record<string, unknown>).email;
    if (typeof email === 'string' && email.trim()) return email.trim();
  }
  return null;
}
