import { test, expect } from '@playwright/test';

function parseNaira(text: string): number {
  const cleaned = text.replace(/[^\d.]/g, '');
  return Math.round(Number(cleaned) * 100);
}

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function signIn(page: any, name: string, pin: string) {
  await page.goto('/login');
  await page.getByLabel('Who is on duty?').selectOption({ label: name });
  await page.getByLabel('PIN').fill(pin);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Good day/ })).toBeVisible();
}

async function signOut(page: any) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
}

async function recordEvaWaterSale(page: any): Promise<number> {
  await page.goto('/counter');
  await expect(page.getByRole('heading', { name: 'Counter' })).toBeVisible();
  const find = page.getByLabel('Find product');
  await find.fill('Eva Table Water 75cl');
  const result = page.locator('li', { hasText: 'Eva Table Water 75cl' });
  await expect(result).toBeVisible({ timeout: 20000 });
  await result.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Complete sale' }).click();
  await expect(page.getByTestId('receipt')).toContainText('Served by');
  const totalText = await page.getByTestId('receipt-total').textContent();
  return parseNaira(totalText ?? '0');
}

function byStaffTable(page: any) {
  return page.locator('h2', { hasText: 'By staff' }).locator('xpath=following-sibling::table[1]');
}

async function readStaffRow(page: any, name: string) {
  const row = byStaffTable(page).locator('tr', { hasText: name });
  if (await row.count() === 0) return { count: 0, totalKobo: 0 };
  const cells = row.locator('td');
  return {
    count: Number((await cells.nth(1).textContent()) ?? '0'),
    totalKobo: parseNaira((await cells.nth(2).textContent()) ?? '0'),
  };
}

test(`Done when 1: When Bisi records a sale, the generated receipt displays "Served by Bisi" (or the correct staff name) regardless of concurrent sales activity.`, async ({ page }) => {
  await signIn(page, 'Bisi Adewale', '2468');
  await recordEvaWaterSale(page);
  await expect(page.getByTestId('served-by')).toHaveText('Bisi Adewale');
});

test(`Done when 2: The "By staff" figures in the DailyReport accurately reflect the total sales for each staff member, matching the staff who actually performed each sale.`, async ({ page }) => {
  await signIn(page, 'Tunde Bello', '1357');
  await page.goto('/reports/daily');
  await expect(page.getByRole('heading', { name: 'Daily sales report' })).toBeVisible();
  await expect(byStaffTable(page)).toBeVisible();
  const bisiBefore = await readStaffRow(page, 'Bisi Adewale');
  const musaBefore = await readStaffRow(page, 'Musa Ibrahim');
  await signOut(page);

  await signIn(page, 'Bisi Adewale', '2468');
  const bisiSaleKobo = await recordEvaWaterSale(page);
  await signOut(page);

  await signIn(page, 'Musa Ibrahim', '1122');
  const musaSaleKobo = await recordEvaWaterSale(page);
  await signOut(page);

  await signIn(page, 'Tunde Bello', '1357');
  await page.goto('/reports/daily');
  await expect(byStaffTable(page)).toBeVisible();
  const bisiAfter = await readStaffRow(page, 'Bisi Adewale');
  const musaAfter = await readStaffRow(page, 'Musa Ibrahim');

  expect(bisiAfter.count).toBe(bisiBefore.count + 1);
  expect(bisiAfter.totalKobo).toBe(bisiBefore.totalKobo + bisiSaleKobo);
  expect(musaAfter.count).toBe(musaBefore.count + 1);
  expect(musaAfter.totalKobo).toBe(musaBefore.totalKobo + musaSaleKobo);
});

test(`Done when 3: When a staff member logs a batch receipt (e.g., delivery received), the batch shows "received by" the staff member who entered the record.`, async ({ page }) => {
  const batchNo = `E2E-EVA-${Date.now()}`;
  await signIn(page, 'Tunde Bello', '1357');
  await page.goto('/products');
  await page.getByLabel('Search products').fill('Eva Table Water 75cl');
  await page.getByRole('link', { name: 'Eva Table Water 75cl' }).click();
  await expect(page.getByRole('heading', { name: 'Eva Table Water 75cl' })).toBeVisible();
  await page.getByLabel('Batch number').fill(batchNo);
  await page.getByLabel('Expiry date').fill(futureDate(365));
  await page.getByLabel('Quantity received').fill('5');
  await page.getByLabel('Cost price per unit (₦)').fill('150');
  await page.getByRole('button', { name: 'Receive stock' }).click();
  await expect(page.getByTestId('batches').locator('tr', { hasText: batchNo })).toContainText('Tunde Bello');
});
