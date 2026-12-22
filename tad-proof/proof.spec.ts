import { test, expect } from '@playwright/test';

test('Done when 1: When a product price is changed on its page and saved, the Counter page shows the new price without a full page reload.', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is on duty?').selectOption({ label: 'Ngozi Okeke' });
  await page.getByLabel('PIN').fill('2580');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByLabel('Search products', { exact: true }).fill('Indomie Chicken');
  const indomieLink = page.getByRole('link', { name: 'Indomie Chicken 70g', exact: true });
  await expect(indomieLink).toBeVisible();
  await indomieLink.click();

  await page.getByRole('button', { name: 'Edit details', exact: true }).click();
  const priceInput = page.getByLabel('Selling price (₦)');
  const currentPrice = Number(await priceInput.inputValue());
  const newPrice = currentPrice === 250 ? 270 : 250;
  await priceInput.fill(String(newPrice));
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByTestId('price')).toHaveText(`₦${newPrice}.00`);

  await page.evaluate(() => {
    (window as Window & { counterFreshnessMarker?: string }).counterFreshnessMarker = 'same-document';
  });

  await page.getByRole('link', { name: 'Counter', exact: true }).click();
  await page.getByLabel('Find product', { exact: true }).fill('Indomie Chicken');
  const indomieCard = page.locator('li', { hasText: 'Indomie Chicken 70g' });
  await expect(indomieCard).toContainText(`₦${newPrice}.00`);
  expect(
    await page.evaluate(() => (window as Window & { counterFreshnessMarker?: string }).counterFreshnessMarker),
  ).toBe('same-document');
});

test('Done when 2: When stock is received for a product that was out of stock, the Counter page shows it in stock and its Add button works, without a full page reload.', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Who is on duty?').selectOption({ label: 'Ngozi Okeke' });
  await page.getByLabel('PIN').fill('2580');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByLabel('Search products', { exact: true }).fill('Ventolin');
  const ventolinLink = page.getByRole('link', { name: 'Ventolin Inhaler 100mcg', exact: true });
  await expect(ventolinLink).toBeVisible();
  await ventolinLink.click();
  await expect(page.getByTestId('sellable')).toHaveText('0');

  const batchNo = `QA-VNT-${Date.now()}`;
  const expiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.getByLabel('Batch number').fill(batchNo);
  await page.getByLabel('Expiry date').fill(expiry);
  await page.getByLabel('Quantity received').fill('5');
  await page.getByLabel('Cost price per unit (₦)').fill('4000');
  await page.getByRole('button', { name: 'Receive stock', exact: true }).click();
  await expect(page.getByText(`Received 5 from batch ${batchNo}.`, { exact: true })).toBeVisible();
  await expect(page.getByTestId('sellable')).toHaveText('5');
  await expect(page.locator('tr', { hasText: batchNo })).toContainText('5');

  await page.evaluate(() => {
    (window as Window & { counterFreshnessMarker?: string }).counterFreshnessMarker = 'same-document';
  });

  await page.getByRole('link', { name: 'Counter', exact: true }).click();
  await page.getByLabel('Find product', { exact: true }).fill('Ventolin');
  const ventolinCard = page.locator('li', { hasText: 'Ventolin Inhaler 100mcg' });
  await expect(ventolinCard).toContainText('5 available');
  const addButton = ventolinCard.getByRole('button', { name: 'Add', exact: true });
  await expect(addButton).toBeEnabled();
  await addButton.click();
  await expect(page.getByTestId('cart')).toContainText('Ventolin Inhaler 100mcg');
  expect(
    await page.evaluate(() => (window as Window & { counterFreshnessMarker?: string }).counterFreshnessMarker),
  ).toBe('same-document');
});
