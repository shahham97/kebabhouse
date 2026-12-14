import { describe, expect, it } from 'vitest';
import {
  LOCKOUT_THRESHOLD,
  buildFailureBreakdownText,
  describeUserAgent,
  formatLockoutDuration,
  formatRemainingLockout,
  getLockoutDurationMinutes,
  isAdminSubdomainHost,
  isLocalDevHost,
  resolveAdminPortalOrigin,
} from '@/lib/security-policy';
import { renderSecurityLockoutEmail } from '@/lib/email/templates';
import { classifyAuditEvent, extractStoredActorEmail } from '@/lib/audit-meta';

describe('Security Policy — Progressive Collective Device Lockout', () => {
  it('enforces 3-strike collective threshold and escalating durations (30m -> 6h -> 24h -> 72h)', () => {
    expect(LOCKOUT_THRESHOLD).toBe(3);
    expect(getLockoutDurationMinutes(1)).toBe(30);
    expect(getLockoutDurationMinutes(2)).toBe(360);
    expect(getLockoutDurationMinutes(3)).toBe(1440);
    expect(getLockoutDurationMinutes(4)).toBe(4320);
    expect(getLockoutDurationMinutes(10)).toBe(4320);

    expect(formatLockoutDuration(30)).toBe('30 minutes');
    expect(formatLockoutDuration(360)).toBe('6 hours');
    expect(formatLockoutDuration(1440)).toBe('24 hours');
    expect(formatLockoutDuration(4320)).toBe('72 hours');
  });

  it('builds accurate collective failure breakdowns for mixed password + PIN attempts', () => {
    expect(buildFailureBreakdownText(2, 1)).toContain('2 wrong password/credential entries');
    expect(buildFailureBreakdownText(2, 1)).toContain('1 wrong PIN entry');
    expect(buildFailureBreakdownText(2, 1)).toContain('3 collective failed attempts');

    expect(buildFailureBreakdownText(1, 2)).toContain('1 wrong password/credential entry');
    expect(buildFailureBreakdownText(1, 2)).toContain('2 wrong PIN entries');

    expect(buildFailureBreakdownText(0, 3)).toContain('3 wrong PIN entries');
  });

  it('formats remaining lockout countdown cleanly', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    expect(formatRemainingLockout(new Date('2026-12-15T10:29:30Z'), now)).toBe('29m 30s');
    expect(formatRemainingLockout(new Date('2026-12-15T16:00:00Z'), now)).toBe('6h 0m');
    expect(formatRemainingLockout(new Date('2026-12-15T09:59:00Z'), now)).toBe('0s');
  });

  it('detects admin subdomain hosts and local dev hosts accurately', () => {
    expect(isAdminSubdomainHost('admin.starkebabhouse.com.au')).toBe(true);
    expect(isAdminSubdomainHost('admin.localhost:3000')).toBe(true);
    expect(isAdminSubdomainHost('starkebabhouse.com.au')).toBe(false);
    expect(isAdminSubdomainHost('www.starkebabhouse.com.au')).toBe(false);
    expect(isAdminSubdomainHost('localhost:3000')).toBe(false);

    expect(isLocalDevHost('localhost:3000')).toBe(true);
    expect(isLocalDevHost('127.0.0.1:3000')).toBe(true);
    expect(isLocalDevHost('admin.localhost:3000')).toBe(true);
    expect(isLocalDevHost('starkebabhouse.com.au')).toBe(false);

    expect(resolveAdminPortalOrigin('www.starkebabhouse.com.au')).toBe(
      'https://admin.starkebabhouse.com.au'
    );
    expect(resolveAdminPortalOrigin('localhost:3000')).toBe('http://admin.localhost:3000');
  });

  it('describes common browser User-Agent strings', () => {
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
      )
    ).toBe('Chrome on Windows');
    expect(
      describeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1'
      )
    ).toBe('Safari on iOS');
  });

  it('renders branded security lockout email with IP, duration, breakdown, and XSS escaping', () => {
    const email = renderSecurityLockoutEmail({
      storeName: 'Star Kebab House',
      ip: '203.0.113.42',
      deviceLabel: 'Chrome on Windows',
      deviceKeyShort: 'dev:abcdef1234',
      userAgent: 'Chrome <script>alert(1)</script>',
      durationLabel: '30 minutes',
      lockoutLevel: 1,
      lockedUntilFormatted: '15 Dec 2026, 11:30 AM',
      occurredAtFormatted: '15 Dec 2026, 11:00 AM',
      wrongPasswordCount: 2,
      wrongPinCount: 1,
      failureBreakdown:
        '2 wrong password/credential entries and 1 wrong PIN entry (3 collective failed attempts)',
      portal: 'staff',
      attemptedEmails: ['staff@starkebab.com.au'],
      securityAuditUrl: 'https://admin.starkebabhouse.com.au/admin/security-audit?tab=lockouts',
    });

    expect(email.subject).toContain('203.0.113.42');
    expect(email.subject).toContain('30 minutes');
    expect(email.html).toContain('203.0.113.42');
    expect(email.html).toContain('2 wrong password/credentials, 1 wrong PIN');
    expect(email.html).not.toContain('<script>');
    expect(email.text).toContain('203.0.113.42');
    expect(email.text).toContain('Strike #1');
  });

  it('classifies security audit events and extracts stored actor emails', () => {
    const locked = classifyAuditEvent('security.device_locked', {
      result: { name: '203.0.113.42 (30 minutes)' },
    });
    expect(locked.category).toBe('danger');
    expect(locked.categoryLabel).toBe('Device Locked');

    const failed = classifyAuditEvent('security.login_failed', {});
    expect(failed.category).toBe('danger');
    expect(failed.categoryLabel).toBe('Failed Auth');

    const unlocked = classifyAuditEvent('admin.security.unlockDevice', {});
    expect(unlocked.category).toBe('sensitive');

    expect(
      extractStoredActorEmail({ _meta: { email: 'admin@starkebab.com.au', roleName: 'Super Admin' } })
    ).toBe('admin@starkebab.com.au');
  });
});
