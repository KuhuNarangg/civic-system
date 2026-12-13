const { test, expect } = require('@playwright/test');

test('the public transparency dashboard loads without auth', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: /Transparency dashboard/i })).toBeVisible();
  // Leaderboard section is present (contributors heading).
  await expect(page.getByText(/Top contributors/i)).toBeVisible();
});

test('the live map page loads', async ({ page }) => {
  await page.goto('/map');
  await expect(page.getByText(/Issues happening near you/i)).toBeVisible();
});
