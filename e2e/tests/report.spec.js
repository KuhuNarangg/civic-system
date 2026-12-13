const { test, expect } = require('@playwright/test');

const unique = () => `e2e_${Date.now()}_${Math.floor(Math.random() * 1e4)}@test.com`;

// Register (which logs in), then submit a report end-to-end.
test('a citizen can submit a report', async ({ page }) => {
  await page.goto('/register');
  await page.locator('input[type="text"]').first().fill('E2E Reporter');
  await page.locator('input[type="email"]').fill(unique());
  const pwd = page.locator('input[type="password"]');
  await pwd.nth(0).fill('secret123');
  await pwd.nth(1).fill('secret123');
  await page.locator('button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cr_token'))).toBeTruthy();

  await page.goto('/report');
  // Geolocation is denied, so the form falls back to a default pin.
  await page.getByPlaceholder(/pothole/i).fill('E2E pothole on Main Road');
  await page.getByPlaceholder(/Describe the issue/i).fill('A deep pothole reported by the E2E suite.');
  await page.getByRole('button', { name: /Submit Complaint/i }).click();

  await expect(page.getByText(/Complaint Submitted!/i)).toBeVisible();
});
