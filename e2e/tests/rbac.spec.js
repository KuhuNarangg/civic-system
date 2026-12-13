const { test, expect } = require('@playwright/test');

const unique = () => `e2e_${Date.now()}_${Math.floor(Math.random() * 1e4)}@test.com`;

// A citizen must be redirected away from the admin-only route.
test('a citizen cannot open the admin dashboard', async ({ page }) => {
  await page.goto('/register');
  await page.locator('input[type="text"]').first().fill('E2E NotAdmin');
  await page.locator('input[type="email"]').fill(unique());
  const pwd = page.locator('input[type="password"]');
  await pwd.nth(0).fill('secret123');
  await pwd.nth(1).fill('secret123');
  await page.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cr_token'))).toBeTruthy();

  await page.goto('/admin');
  // PrivateRoute adminOnly redirects citizens to "/".
  await expect(page).toHaveURL(/\/$/);
});

test('an unauthenticated user is redirected to login for a protected route', async ({ page }) => {
  await page.goto('/my-complaints');
  await expect(page).toHaveURL(/\/login$/);
});
