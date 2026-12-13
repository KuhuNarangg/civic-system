const { test, expect } = require('@playwright/test');

const unique = () => `e2e_${Date.now()}_${Math.floor(Math.random() * 1e4)}@test.com`;

test('a citizen can register and is logged in', async ({ page }) => {
  await page.goto('/register');
  await page.locator('input[type="text"]').first().fill('E2E Citizen');
  await page.locator('input[type="email"]').fill(unique());
  const pwd = page.locator('input[type="password"]');
  await pwd.nth(0).fill('secret123');
  await pwd.nth(1).fill('secret123');
  await page.locator('button[type="submit"]').click();

  // On success the app stores an access token and navigates away from /register.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cr_token'))).toBeTruthy();
  await expect(page).not.toHaveURL(/\/register$/);
});

test('the seeded demo citizen can log in', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('citizen@demo.gov');
  await page.locator('input[type="password"]').fill(process.env.SEED_DEMO_PASSWORD || 'Demo@12345');
  await page.locator('button[type="submit"]').click();

  await expect.poll(() => page.evaluate(() => localStorage.getItem('cr_token'))).toBeTruthy();
});
