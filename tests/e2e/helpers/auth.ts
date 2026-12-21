import { expect, type Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

export function isProdBaseUrl(): boolean {
  return BASE_URL.includes('starkebabhouse.com.au');
}

export function adminUrl(subpath = ''): string {
  const clean = subpath.replace(/^\/+/, '');
  if (isProdBaseUrl()) {
    return clean ? `https://admin.starkebabhouse.com.au/${clean}` : 'https://admin.starkebabhouse.com.au/';
  }
  return clean ? `/admin/${clean}` : '/admin';
}

export async function loginStaffForKds(page: Page): Promise<void> {
  await page.goto('/staff/login');
  await page.locator('#staff-email').fill('admin@starkebab.com.au');
  await page.locator('#staff-password').fill('StarAdmin123!');
  await page.getByRole('button', { name: /Sign In to Staff Portal/i }).click();
  await expect(page).toHaveURL(/\/(till|station)/, { timeout: 30000 });
}

export async function loginAdminPortal(page: Page): Promise<void> {
  const loginPath = isProdBaseUrl()
    ? 'https://admin.starkebabhouse.com.au/login'
    : '/admin/login';
  await page.goto(loginPath);
  await page.locator('#admin-email').fill('admin@starkebab.com.au');
  await page.locator('#admin-password').fill('StarAdmin123!');
  await page.getByRole('button', { name: /Sign In to Admin Portal/i }).click();
  if (isProdBaseUrl()) {
    await expect(page).toHaveURL(/^https:\/\/admin\.starkebabhouse\.com\.au(\/|\/admin)?$/, {
      timeout: 30000,
    });
  } else {
    await expect(page).toHaveURL(/\/admin$/, { timeout: 30000 });
  }
}
