import { describe, expect, it } from 'vitest';
import {
  classifyAuditEvent,
  extractStoredRoleName,
  redactSensitiveData,
} from '@/lib/audit-meta';

describe('audit-meta classification & redaction', () => {
  it('marks created/added products, variants, deals, and staff as green (create)', () => {
    expect(classifyAuditEvent('admin.catalog.createProduct', { name: 'Lamb Kebab' }).category).toBe(
      'create'
    );
    expect(classifyAuditEvent('admin.catalog.addVariant', { name: 'Large' }).category).toBe(
      'create'
    );
    expect(classifyAuditEvent('admin.deals.createCoupon', { code: 'HALAL10' }).category).toBe(
      'create'
    );
    expect(
      classifyAuditEvent('admin.catalog.toggleProductActive', { result: { active: true } }).category
    ).toBe('create');
  });

  it('marks disabled, deleted, cancelled, and refunded actions as red (danger)', () => {
    expect(classifyAuditEvent('admin.cms.deleteNavItem', { deleted: true }).category).toBe(
      'danger'
    );
    expect(
      classifyAuditEvent('admin.catalog.toggleProductActive', { result: { active: false } })
        .category
    ).toBe('danger');
    expect(
      classifyAuditEvent('admin.staff.toggleActive', { result: { active: false } }).category
    ).toBe('danger');
    expect(classifyAuditEvent('till.order.cancel').category).toBe('danger');
    expect(classifyAuditEvent('till.order.refund').category).toBe('danger');
  });

  it('marks payment settings and sensitive info updates as orange (sensitive)', () => {
    expect(classifyAuditEvent('admin.settings.savePaymentSettings').category).toBe('sensitive');
    expect(classifyAuditEvent('admin.staff.updateCredentials').category).toBe('sensitive');
    expect(classifyAuditEvent('admin.roles.updatePermissions').category).toBe('sensitive');
    expect(classifyAuditEvent('admin.settings.updateStore').category).toBe('sensitive');
    expect(classifyAuditEvent('admin.audit.export').category).toBe('sensitive');
    expect(classifyAuditEvent('staff.login').category).toBe('sensitive');
  });

  it('redacts sensitive keys recursively without losing non-sensitive fields', () => {
    const redacted = redactSensitiveData({
      name: 'Admin',
      adminPassword: 'super-secret-password',
      stripeSecretKey: 'sk_live_12345',
      nested: { newPin: '1234', active: true },
    }) as Record<string, unknown>;

    expect(redacted.name).toBe('Admin');
    expect(redacted.adminPassword).toBe('[REDACTED]');
    expect(redacted.stripeSecretKey).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).newPin).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).active).toBe(true);
  });

  it('extracts stored roleName from afterJson._meta', () => {
    expect(extractStoredRoleName({ _meta: { roleName: 'Super Admin' }, result: { id: '1' } })).toBe(
      'Super Admin'
    );
    expect(extractStoredRoleName({ ok: true })).toBeNull();
  });
});
