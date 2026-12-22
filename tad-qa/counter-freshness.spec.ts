import { expect, test, type Page } from '@playwright/test'

async function signIn(page: Page) {
  await page.goto('/login')

  const owner = page.getByRole('button', { name: 'Ngozi Okeke' }).first()
  if (await owner.count()) {
    await owner.click()
  } else {
    const staffSelect = page.locator('select').first()
    if (await staffSelect.count()) {
      await staffSelect.selectOption({ label: 'Ngozi Okeke' })
    }
  }

  let pin = page.locator('input[type="password"], input[name="pin"], input[inputmode="numeric"]').first()
  if (!(await pin.count())) {
    pin = page.getByLabel(/pin/i).first()
  }

  if (await pin.count()) {
    await pin.fill('2580')
  } else {
    for (const digit of ['2', '5', '8', '0']) {
      await page.getByRole('button', { name: digit, exact: true }).first().click()
    }
  }

  const submit = page.getByRole('button', { name: /sign in|log in|login|continue|enter/i }).first()
  if (await submit.count()) {
    await submit.click()
  }

  await expect(page).not.toHaveURL(/\/login/)
}

async function clickNav(page: Page, name: string) {
  const link = page.getByRole('link', { name }).first()
  if (await link.count()) {
    await link.click()
    return
  }

  const button = page.getByRole('button', { name }).first()
  if (await button.count()) {
    await button.click()
    return
  }

  await page.getByText(name, { exact: true }).first().click()
}

async function openProduct(page: Page, productName: string) {
  await clickNav(page, 'Products')

  const search = page.getByPlaceholder(/search/i).or(page.getByRole('searchbox')).first()
  if (await search.count()) {
    await search.fill(productName)
  }

  const link = page.getByRole('link', { name: productName }).first()
  if (await link.count()) {
    await link.click()
  } else {
    await page.getByText(productName).first().click()
  }

  await page.waitForURL(/\/products\/[^/]+/)
}

async function fillField(page: Page, names: string[], labels: RegExp[], value: string) {
  for (const name of names) {
    const input = page.locator(`input[name="${name}"]`).first()
    if (await input.count()) {
      await input.fill(value)
      return
    }
  }

  for (const label of labels) {
    const input = page.getByLabel(label).first()
    if (await input.count()) {
      await input.fill(value)
      return
    }
  }

  throw new Error(`Could not find input ${names.join(' or ')}`)
}

function nairaPattern(amount: number) {
  return new RegExp(`₦\\s?${amount.toLocaleString('en-US')}(?:\\.00)?`)
}

async function readPrice(page: Page) {
  const text = await page.getByText(/₦\s?[\d,]+(?:\.\d{2})?/).first().innerText()
  return Number(text.replace(/[^\d.]/g, ''))
}

async function readSellable(page: Page) {
  const pattern = /(\d+)\s*(?:available|sellable)|(?:available|sellable)\D*(\d+)/i
  const text = await page.getByText(pattern).first().innerText()
  const match = text.match(pattern)
  if (!match) throw new Error(`Could not read sellable count from ${text}`)
  return Number(match[1] ?? match[2])
}

async function editPrice(page: Page, productName: string) {
  await openProduct(page, productName)
  const price = (await readPrice(page)) + 20
  await page.getByRole('button', { name: /edit/i }).first().click()
  await fillField(page, ['price', 'priceNaira'], [/^price/i, /price/i], String(price))
  await page.getByRole('button', { name: /^save/i }).first().click()
  await expect(page.getByText(nairaPattern(price)).first()).toBeVisible()
  return price
}

async function receiveStock(page: Page, productName: string, qty: number) {
  await openProduct(page, productName)
  const sellable = (await readSellable(page)) + qty
  await fillField(page, ['batchNo'], [/batch number/i, /batch no/i, /batch/i], `QA-${Date.now()}`)
  await fillField(page, ['expiryDate'], [/expiry/i], '2031-12-31')
  await fillField(page, ['qty', 'quantity'], [/quantity/i], String(qty))
  await fillField(page, ['costNaira', 'cost', 'costKobo'], [/cost/i], '100')
  await page.getByRole('button', { name: /receive/i }).first().click()
  await expect(page.getByText(/received/i).first()).toBeVisible()
  await expect.poll(() => readSellable(page)).toBe(sellable)
  return sellable
}

async function searchCounter(page: Page, query: string) {
  const search = page.getByPlaceholder(/search/i).or(page.getByRole('searchbox')).first()
  await search.fill(query)
}

test('Counter shows a changed price and received stock without a reload', async ({ page }) => {
  test.setTimeout(60_000)

  await signIn(page)
  await page.waitForLoadState('load')
  let pageLoads = 0
  page.on('load', () => {
    pageLoads += 1
  })

  const price = await editPrice(page, 'Indomie Chicken 70g')
  await clickNav(page, 'Counter')
  await searchCounter(page, 'Indomie Chicken 70g')
  const priceRow = page.getByRole('row').filter({ hasText: 'Indomie Chicken 70g' }).first()
  await expect(priceRow).toBeVisible()
  await expect(priceRow).toContainText(nairaPattern(price))

  const sellable = await receiveStock(page, 'Ventolin Inhaler 100mcg', 5)
  await clickNav(page, 'Counter')
  await searchCounter(page, 'Ventolin Inhaler 100mcg')
  const stockRow = page.getByRole('row').filter({ hasText: 'Ventolin Inhaler 100mcg' }).first()
  await expect(stockRow).toBeVisible()
  await expect(stockRow).toContainText(new RegExp(`${sellable}\\s*available`, 'i'))
  await expect(stockRow.getByRole('button', { name: /add/i })).toBeEnabled()
  expect(pageLoads).toBe(0)
})
