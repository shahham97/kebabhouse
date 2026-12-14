import { expect, test } from '@playwright/test';

test.describe('Security Audit, Collective 3-Strike Device Lockout, PIN Login & Admin Subdomain', () => {
  test('Test 1: Admin PIN Login (1111) + Staff PIN Login (2222) + Staff PIN rejected on Admin Portal', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();

    try {
      // 1. On /admin/login, switch to Admin PIN Pad and try Counter Staff PIN (2222) -> rejected
      await page.goto('/admin/login');
      await page.getByRole('button', { name: /Admin PIN Pad/i }).click();
      for (const d of ['2', '2', '2', '2']) {
        await page.getByRole('button', { name: d, exact: true }).click();
      }
      await page.getByRole('button', { name: /Sign In with Admin PIN/i }).click();
      await expect(page.getByText(/Administrators & Managers only/i)).toBeVisible({
        timeout: 15000,
      });

      // 2. Enter Admin PIN (1111) -> signs into /admin
      for (const d of ['1', '1', '1', '1']) {
        await page.getByRole('button', { name: d, exact: true }).click();
      }
      await page.getByRole('button', { name: /Sign In with Admin PIN/i }).click();
      await expect(page).toHaveURL(/\/admin$/, { timeout: 45000 });
      await expect(page.getByText(/Usama/i).first()).toBeVisible();

      // 3. Separate browser context: Staff signs in via Staff PIN Pad (2222) -> /till
      const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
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
      } finally {
        await staffCtx.close();
      }
    } finally {
      await ctx.close();
    }
  });

  test('Test 2: Collective 3-strike lockout (2 wrong passwords + 1 wrong PIN) locks ONLY that device across tabs, other device can log in, Admin unlocks via Security Audit', async ({
    browser,
  }) => {
    const lockedDeviceCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const otherDeviceCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const lockedPage = await lockedDeviceCtx.newPage();
    const adminPage = await otherDeviceCtx.newPage();

    try {
      // 1. Locked device: 2 wrong password attempts on /staff/login
      await lockedPage.goto('/staff/login');
      for (let i = 0; i < 2; i++) {
        await lockedPage.locator('#staff-email').fill('staff@starkebab.com.au');
        await lockedPage.locator('#staff-password').fill(`WrongPass${i}!`);
        await lockedPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
        await expect(lockedPage.getByText(/Invalid email or password/i)).toBeVisible({
          timeout: 15000,
        });
      }

      // 2. 3rd collective wrong attempt: 1 wrong PIN on Staff PIN Pad -> triggers 30-min device lockout!
      await lockedPage.getByRole('button', { name: /Staff PIN Pad/i }).click();
      for (const d of ['9', '9', '9', '9']) {
        await lockedPage.getByRole('button', { name: d, exact: true }).click();
      }
      await lockedPage.getByRole('button', { name: /Sign In with Staff PIN/i }).click();
      await expect(lockedPage.getByTestId('device-lockout-banner')).toBeVisible({ timeout: 15000 });
      await expect(lockedPage.getByText(/30 minutes/i).first()).toBeVisible();

      // 3. Open a SECOND tab on the SAME locked browser profile -> /admin/login is ALSO locked!
      const secondTabOnLockedDevice = await lockedDeviceCtx.newPage();
      await secondTabOnLockedDevice.goto('/admin/login');
      await expect(secondTabOnLockedDevice.getByTestId('device-lockout-banner')).toBeVisible({
        timeout: 15000,
      });

      // 4. Separate device/browser profile logs in cleanly with valid staff credentials (NOT account-locked!)
      const otherStaffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const otherStaffPage = await otherStaffCtx.newPage();
      try {
        await otherStaffPage.goto('/staff/login');
        await otherStaffPage.locator('#staff-email').fill('staff@starkebab.com.au');
        await otherStaffPage.locator('#staff-password').fill('StarStaff123!');
        await otherStaffPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
        await expect(otherStaffPage).toHaveURL(/\/till/, { timeout: 45000 });
      } finally {
        await otherStaffCtx.close();
      }

      // 5. Admin signs in on separate device and opens Security Audit tab
      await adminPage.goto('/admin/login');
      await adminPage.locator('#admin-email').fill('admin@starkebab.com.au');
      await adminPage.locator('#admin-password').fill('StarAdmin123!');
      await adminPage.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
      await expect(adminPage).toHaveURL(/\/admin$/, { timeout: 45000 });

      await adminPage.goto('/admin/security-audit');
      await expect(adminPage.getByRole('heading', { name: /^Security Audit$/i })).toBeVisible();

      // Verify Activity & Security Log sub-tab displays email & lockout event
      await expect(adminPage.getByText(/Account Username & Email/i)).toBeVisible();
      await expect(adminPage.getByText(/security\.device_locked/i).first()).toBeVisible();

      // 6. Switch to PIN Management sub-tab -> update Jack Thompson's PIN to 4545, then restore to 3333
      await adminPage.getByRole('tab', { name: /PIN Management/i }).click();
      const jackPinInput = adminPage.getByLabel(/New PIN for Jack Thompson/i);
      await expect(jackPinInput).toBeVisible();
      await jackPinInput.fill('4545');
      await jackPinInput.locator('..').getByRole('button', { name: /Save PIN/i }).click();
      await expect(adminPage.getByText(/PIN updated for Jack Thompson/i)).toBeVisible({
        timeout: 15000,
      });

      // Restore Jack Thompson's PIN back to 3333
      await jackPinInput.fill('3333');
      await jackPinInput.locator('..').getByRole('button', { name: /Save PIN/i }).click();
      await expect(adminPage.getByText(/PIN updated for Jack Thompson/i)).toBeVisible({
        timeout: 15000,
      });

      // 7. Switch to Device Lockouts sub-tab -> verify locked device + breakdown + email alert -> click Unlock Device
      await adminPage.getByRole('tab', { name: /Device Lockouts/i }).click();
      const lockedRow = adminPage
        .getByTestId('device-lockout-row')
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

      // 8. Switch to Security & Rate Limits sub-tab -> verify policy overview renders
      await adminPage.getByRole('tab', { name: /Security & Rate Limits/i }).click();
      await expect(adminPage.getByText(/Collective 3-Strike Device Lockout/i)).toBeVisible();

      // 9. Mobile responsiveness check (390px) on /admin/security-audit
      await adminPage.setViewportSize({ width: 390, height: 844 });
      const overflow = await adminPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, 'Mobile /admin/security-audit horizontal overflow').toBeLessThanOrEqual(4);

      // 10. Previously locked device reloads /staff/login and can now log in cleanly!
      await lockedPage.goto('/staff/login');
      await expect(lockedPage.getByTestId('device-lockout-banner')).toHaveCount(0);
      await lockedPage.locator('#staff-email').fill('staff@starkebab.com.au');
      await lockedPage.locator('#staff-password').fill('StarStaff123!');
      await lockedPage.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
      await expect(lockedPage).toHaveURL(/\/till/, { timeout: 45000 });
    } finally {
      await lockedDeviceCtx.close();
      await otherDeviceCtx.close();
    }
  });

  test('Test 3: Admin subdomain (admin.starkebabhouse.com.au) serves Admin Login at root with noindex header', async ({
    request,
  }) => {
    const res = await request.get('/', {
      headers: {
        'x-forwarded-host': 'admin.starkebabhouse.com.au',
      },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()['x-robots-tag']).toContain('noindex');
    const html = await res.text();
    expect(html).toContain('Executive Admin Portal');
    expect(html).toContain('Admin PIN Pad');
  });
});
