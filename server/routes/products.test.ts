import { describe, expect, it } from 'vitest'
import { createApi } from '../app.ts'
import { emptyShop } from '../test-helpers.ts'
import { signIn } from '../services/staff.ts'
import { createProduct, getProduct, validateProductInput } from '../services/products.ts'

function setup() {
  const { db } = emptyShop()
  const api = createApi(db)
  const manager = db
    .prepare("SELECT id, pin FROM staff WHERE role = 'manager' LIMIT 1")
    .get() as { id: number; pin: string } | undefined
  const staffId = manager ? manager.id : 1
  const session = signIn(db, staffId, manager ? manager.pin : '')
  const token = session?.token ?? ''
  const productId = createProduct(
    db,
    validateProductInput({
      sku: 'LON-DS',
      name: 'Artemether/Lumefantrine 80/480 (Lonart DS)',
      category: 'Medicines',
      priceKobo: 2800,
      reorderLevel: 8,
    }),
  )
  return { db, api, token, productId }
}

async function receive(
  api: ReturnType<typeof createApi>,
  token: string,
  productId: number,
  qty: number,
) {
  return api.request(`/api/products/${productId}/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      batchNo: 'LON-001',
      expiryDate: '2027-12-31',
      qty,
      costKobo: 2000,
    }),
  })
}

describe('receiving a batch', () => {
  it('accepts a quantity of 1 and makes it available for sale', async () => {
    const { db, api, token, productId } = setup()
    const before = getProduct(db, productId)
    const res = await receive(api, token, productId, 1)
    expect(res.status).toBe(201)
    const after = getProduct(db, productId)
    expect(after.stockOnHand).toBe(before.stockOnHand + 1)
    expect(after.sellable).toBe(before.sellable + 1)
  })

  it('rejects a quantity of 0 and leaves stock unchanged', async () => {
    const { db, api, token, productId } = setup()
    const before = getProduct(db, productId)
    const res = await receive(api, token, productId, 0)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Quantity must be at least 1.')
    const after = getProduct(db, productId)
    expect(after.stockOnHand).toBe(before.stockOnHand)
    expect(after.sellable).toBe(before.sellable)
  })

  it('rejects a negative quantity and leaves stock unchanged', async () => {
    const { db, api, token, productId } = setup()
    const before = getProduct(db, productId)
    const res = await receive(api, token, productId, -2)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Quantity must be at least 1.')
    const after = getProduct(db, productId)
    expect(after.stockOnHand).toBe(before.stockOnHand)
    expect(after.sellable).toBe(before.sellable)
  })

  it('still accepts a quantity of 2', async () => {
    const { db, api, token, productId } = setup()
    const before = getProduct(db, productId)
    const res = await receive(api, token, productId, 2)
    expect(res.status).toBe(201)
    const after = getProduct(db, productId)
    expect(after.stockOnHand).toBe(before.stockOnHand + 2)
    expect(after.sellable).toBe(before.sellable + 2)
  })
})
