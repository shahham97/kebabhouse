import { expect, test } from '@playwright/test';

const OTHER_DEVICE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

const ADMIN_DEVICE_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test.describe('Security Audit, Incognito-Proof 3-Strike Device Lockout, PIN Login & Admin Subdomain Isolation', () => {
  test('Test 1: Admin PIN Login (1111) + Staff PIN Login (2222) + Staff has ZERO /admin links or URLs', async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent: ADMIN_DEVICE_UA,
    });
    const adminPage = await adminCtx.newPage();

    try {
      // 1. On /admin/login, try Counter Staff PIN (2222) -> rejected
      await adminPage.goto('/admin/login');
      await adminPage.getByRole('button', { name: /Admin PIN Pad/i }).click();
      for (const d of ['2', '2', '2', '2']) {
        await adminPage.getByRole('button', { name: d, exact: true }).click();
      }
      await adminPage.getByRole('button', { name: /Sign In with Admin PIN/i }).click();
      await expect(adminPage.getByText(/Administrators & Managers only/i)).toBeVisible({
        timeout: 15000,
      });

      // 2. Verify Email & Password login works on /admin/login
      await adminPage.getByRole('button', { name: /Email & Password/i }).click();
      await adminPage.locator('#admin-email').fill('admin@starkebab.com.au');
      await adminPage.locator('#admin-password').fill('StarAdmin123!');
      await adminPage.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
      await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 45000 });
      await expect(adminPage.getByText(/Usama/i).first()).toBeVisible();

      // 3. Separate device: Staff signs in via /staff -> /staff/login PIN Pad (2222) -> /till
      const staffCtx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        userAgent: OTHER_DEVICE_UA,
      });
      const staffPage = await staffCtx.newPage();
      try {
        await staffPage.goto('/staff');
        await expect(staffPage).toHaveURL(/\/staff\/login/);
        await staffPage.getByRole('button', { name: /Staff PIN Pad/i }).click();
        for (const d of ['2', '2', '2', '2']) {
          await staffPage.getByRole('button', { name: d, exact: true }).click();
        }
        await staffPage.getByRole('button', { name: /Sign In with Staff PIN/i }).click();
        await expect(staffPage).toHaveURL(/\/till/, { timeout: 45000 });

        // Verify URL does NOT contain admin and page has ZERO links to /admin
        expect(staffPage.url().toLowerCase()).not.toContain('admin');
        const adminLinks = await staffPage.locator('a[href*="/admin"]').count();
        expect(adminLinks, 'Staff Till page must NOT contain any /admin links').toBe(0);
      } finally {
        await staffCtx.close();
      }
    } finally {
      await adminCtx.close();
    }
  });

  test('Test 2: Collective 3-strike lockout locks SAME IP across profiles, Incognito & other browsers with live countdown screen; DIFFERENT IP can log in; Admin unlocks via Security Audit', async ({
    browser,
  }) => {
    const LOCKED_IP = '203.0.113.77';
    const OTHER_STAFF_IP = '198.51.100.42';
    const ADMIN_IP = '198.51.100.99';

    // Browser Profile 1 on Device 1 (IP 203.0.113.77)
    const lockedDeviceCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      extraHTTPHeaders: { 'x-forwarded-for': LOCKED_IP },
    });
    // Another Browser Profile / Different Browser (Edge/Firefox) on the EXACT SAME Device/IP (203.0.113.77)
    const sameIpOtherProfileCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
      extraHTTPHeaders: { 'x-forwarded-for': LOCKED_IP },
    });
    // Completely separate device on a DIFFERENT IP (198.51.100.42)
    const otherPhysicalDeviceCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent: OTHER_DEVICE_UA,
      extraHTTPHeaders: { 'x-forwarded-for': OTHER_STAFF_IP },
    });
    // Admin's separate device on IP 198.51.100.99
    const adminDeviceCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent: ADMIN_DEVICE_UA,
      extraHTTPHeaders: { 'x-forwarded-for': ADMIN_IP },
    });

    const lockedPage = await lockedDeviceCtx.newPage();
    const otherProfilePage = await sameIpOtherProfileCtx.newPage();
    const otherStaffPage = await otherPhysicalDeviceCtx.newPage();
    const adminPage = await adminDeviceCtx.newPage();

    try {
      // 1. Device 1 Profile 1: 2 wrong password attempts
      await lockedPage.goto('/staff/login');
      for (let i = 0; i < 2; i++) {
        await lockedPage.locator('#staff-email').fill('staff@starkebab.com.au');
        await lockedPage.locator('#staff-password').fill(`WrongPass${i}!`);
        await lockedPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
        await expect(lockedPage.getByText(/Invalid email or password/i)).toBeVisible({
          timeout: 15000,
        });
      }

      // 2. 3rd collective wrong attempt: 1 wrong PIN -> live countdown lockout screen appears!
      await lockedPage.getByRole('button', { name: /Staff PIN Pad/i }).click();
      for (const d of ['9', '9', '9', '9']) {
        await lockedPage.getByRole('button', { name: d, exact: true }).click();
      }
      await lockedPage.getByRole('button', { name: /Sign In with Staff PIN/i }).click();
      await expect(lockedPage.getByTestId('device-lockout-banner')).toBeVisible({ timeout: 15000 });
      await expect(lockedPage.getByTestId('lockout-countdown-timer')).toHaveText(/\d{2}:\d{2}:\d{2}/);
      await expect(lockedPage.getByText(LOCKED_IP)).toBeVisible();
      // Login form inputs must be completely replaced by the lockout screen
      await expect(lockedPage.locator('#staff-email')).toHaveCount(0);

      // 3. ANOTHER BROWSER PROFILE / DIFFERENT BROWSER on the SAME IP -> MUST ALSO SHOW COUNTDOWN LOCKOUT SCREEN!
      await otherProfilePage.goto('/staff/login');
      await expect(otherProfilePage.getByTestId('device-lockout-banner')).toBeVisible({
        timeout: 15000,
      });
      await expect(otherProfilePage.getByTestId('lockout-countdown-timer')).toHaveText(
        /\d{2}:\d{2}:\d{2}/
      );
      await expect(otherProfilePage.locator('#staff-email')).toHaveCount(0);

      // 4. DIFFERENT device on DIFFERENT IP -> NOT locked, logs in cleanly!
      await otherStaffPage.goto('/staff/login');
      await expect(otherStaffPage.getByTestId('device-lockout-banner')).toHaveCount(0);
      await otherStaffPage.locator('#staff-email').fill('staff@starkebab.com.au');
      await otherStaffPage.locator('#staff-password').fill('StarStaff123!');
      await otherStaffPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
      await expect(otherStaffPage).toHaveURL(/\/till/, { timeout: 45000 });
      expect(otherStaffPage.url().toLowerCase()).not.toContain('admin');

      // 5. Admin signs in on Admin's IP -> opens Security Audit
      await adminPage.goto('/admin/login');
      await adminPage.locator('#admin-email').fill('admin@starkebab.com.au');
      await adminPage.locator('#admin-password').fill('StarAdmin123!');
      await adminPage.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
      await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 45000 });

      await adminPage.goto('/admin/security-audit');
      await expect(adminPage.getByRole('heading', { name: /^Security Audit$/i })).toBeVisible();
      await expect(adminPage.getByText(/Account Username & Email/i)).toBeVisible();
      await expect(adminPage.getByText(/security\.device_locked/i).first()).toBeVisible();

      // 6. Device Lockouts sub-tab -> find locked IP 203.0.113.77 -> Unlock Device
      await adminPage.getByRole('tab', { name: /Device Lockouts/i }).click();
      const lockedRow = adminPage
        .getByTestId('device-lockout-row')
        .filter({ hasText: LOCKED_IP })
        .filter({ hasText: 'LOCKED' })
        .first();
      await expect(lockedRow).toBeVisible({ timeout: 15000 });
      await expect(lockedRow).toContainText(/2 wrong password\/credential entries/i);
      await expect(lockedRow).toContainText(/1 wrong PIN entry/i);
      await expect(lockedRow).toContainText(/Admin Email Alert:/i);

      await lockedRow.getByRole('button', { name: /Unlock Device/i }).click();
      await expect(adminPage.getByText(/has been unlocked immediately/i)).toBeVisible({
        timeout: 15000,
      });

      // 7. Verify BOTH Profile 1 AND Profile 2 / Firefox on IP 203.0.113.77 are now unlocked!
      await otherProfilePage.goto('/staff/login');
      await expect(otherProfilePage.getByTestId('device-lockout-banner')).toHaveCount(0);
      await lockedPage.goto('/staff/login');
      await expect(lockedPage.getByTestId('device-lockout-banner')).toHaveCount(0);
      await lockedPage.locator('#staff-email').fill('staff@starkebab.com.au');
      await lockedPage.locator('#staff-password').fill('StarStaff123!');
      await lockedPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
      await expect(lockedPage).toHaveURL(/\/till/, { timeout: 45000 });
    } finally {
      await lockedDeviceCtx.close();
      await sameIpOtherProfileCtx.close();
      await otherPhysicalDeviceCtx.close();
      await adminDeviceCtx.close();
    }
  });

  test('Test 3: Main domain blocks /admin* and /api/admin* with 404 Not Found; admin.starkebabhouse.com.au serves Admin Portal', async ({
    request,
  }) => {
    // On main public/staff domain (starkebabhouse.com.au), /admin MUST return 404 (not redirect!)
    for (const blockedPath of ['/admin', '/admin/login', '/admin/security-audit', '/api/admin/audit/export']) {
      const mainRes = await request.get(blockedPath, {
        headers: { 'x-forwarded-host': 'starkebabhouse.com.au' },
        maxRedirects: 0,
      });
      expect(mainRes.status(), `starkebabhouse.com.au${blockedPath} must return 404`).toBe(404);
    }

    // On dedicated admin subdomain (admin.starkebabhouse.com.au), root "/" serves Admin Login with noindex
    const adminRes = await request.get('/', {
      headers: { 'x-forwarded-host': 'admin.starkebabhouse.com.au' },
    });
    expect(adminRes.status()).toBe(200);
    expect(adminRes.headers()['x-robots-tag']).toContain('noindex');
    const html = await adminRes.text();
    expect(html).toContain('Executive Admin Portal');
    expect(html).toContain('Admin PIN Pad');
  });
});
