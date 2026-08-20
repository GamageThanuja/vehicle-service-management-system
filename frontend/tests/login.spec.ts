import { expect, test } from '@playwright/test';

// Requires backend (:4000) + frontend (:3000) running and DB seeded.
test.describe('Authentication', () => {
  test('logs in and lands on the dashboard', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('Welcome to VSMS')).toBeVisible();

    await page.getByLabel('Email').fill('admin@vsms.local');
    await page.getByLabel('Password').fill('Admin@123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    // PageHeader renders only its action, so pages have no <h1>; assert on real
    // dashboard content instead, allowing for the initial data fetch.
    await expect(page.getByText('Revenue (this month)')).toBeVisible({ timeout: 15000 });
  });

  test('rejects invalid credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@vsms.local');
    await page.getByLabel('Password').fill('nope');
    await page.getByRole('button', { name: 'Sign in' }).click();
    // Scoped to the form: `next dev` injects its own empty role="alert" overlay node.
    await expect(page.locator('form[aria-label="Login form"] [role="alert"]')).toContainText(
      'Invalid',
    );
  });
});
