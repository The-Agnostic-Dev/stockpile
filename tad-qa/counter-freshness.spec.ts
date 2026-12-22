import { expect, test } from '@playwright/test'

test.use({ baseURL: process.env.TAD_QA_BASE_URL })

test('Counter shows a changed price and received stock without a reload', async ({ page }) => {
  await page.goto('/')

  const staffSelect = page.getByLabel(/staff/i)
  await expect(staffSelect.getByRole('option', { name: 'Ngozi Okeke', exact: true })).toHaveCount(1)
  await staffSelect.selectOption({ label: 'Ngozi Okeke' })
  await page.getByLabel(/pin/i).fill('2580')
  await page.getByRole('button', { name: /sign in|log in|unlock|enter/i }).click()

  await page.getByRole('link', { name: 'Products', exact: true }).click()
  await page.getByPlaceholder(/search/i).fill('Indomie Chicken')
  await page.getByRole('link', { name: 'Indomie Chicken 70g', exact: true }).click()
  await page.getByRole('button', { name: /edit details/i }).click()
  await page.getByLabel(/price/i).fill('270')
  await page.getByRole('button', { name: /save/i }).click()
  await expect(page.getByRole('button', { name: /edit details/i })).toBeVisible()

  await page.getByRole('link', { name: 'Counter', exact: true }).click()
  await page.getByPlaceholder(/search/i).fill('Indomie Chicken')
  const indomieCard = page
    .getByText('Indomie Chicken 70g', { exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space(.)="Add"]][1]')
  await expect(indomieCard).toContainText('₦270.00')

  await page.getByRole('link', { name: 'Products', exact: true }).click()
  await page.getByPlaceholder(/search/i).fill('Ventolin')
  await page.getByRole('link', { name: 'Ventolin Inhaler 100mcg', exact: true }).click()
  await page.getByRole('button', { name: /receive stock/i }).click()
  await page.getByLabel(/batch/i).fill('QA-VENTOLIN-001')
  await page.getByLabel(/expiry/i).fill('2030-12-31')
  await page.getByLabel(/quantity/i).fill('5')
  await page.getByRole('button', { name: /receive/i }).last().click()

  await page.getByRole('link', { name: 'Counter', exact: true }).click()
  await page.getByPlaceholder(/search/i).fill('Ventolin')
  const ventolinCard = page
    .getByText('Ventolin Inhaler 100mcg', { exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space(.)="Add"]][1]')
  await expect(ventolinCard).toContainText(/5\s+available/i)
  const addVentolin = ventolinCard.getByRole('button', { name: 'Add', exact: true })
  await expect(addVentolin).toBeEnabled()
  await addVentolin.click()
  await expect(page.getByText('Ventolin Inhaler 100mcg', { exact: true })).toHaveCount(1)
})
