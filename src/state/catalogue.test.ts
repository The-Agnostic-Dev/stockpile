import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb, resetDb, type DB } from '../../server/db.ts'
import { addDays, shopDate } from '../../server/lib/dates.ts'
import { updateProduct, type CounterProduct } from '../../server/services/products.ts'
import * as catalogueState from './ProductsContext'

const testState = vi.hoisted(() => ({ db: null as unknown as DB }))

vi.mock('../api/client', () => {
  const load = async () => {
    const { counterCatalogue } = await import('../../server/services/products.ts')
    return counterCatalogue(testState.db)
  }
  return {
    counterCatalogue: load,
    getCounterCatalogue: load,
    fetchCounterCatalogue: load,
    api: {
      counterCatalogue: load,
      getCounterCatalogue: load,
      fetchCounterCatalogue: load,
    },
    default: {
      counterCatalogue: load,
      getCounterCatalogue: load,
      fetchCounterCatalogue: load,
    },
  }
})

type CatalogueStore = {
  refreshCatalogue: () => Promise<void>
  getCatalogue: () => CounterProduct[]
}

function counterStore(): CatalogueStore {
  const candidate = catalogueState as unknown as Partial<CatalogueStore>
  if (typeof candidate.refreshCatalogue !== 'function' || typeof candidate.getCatalogue !== 'function') {
    throw new Error('the counter catalogue cannot be reloaded')
  }
  return candidate as CatalogueStore
}

/** A fresh, empty shop database so each test starts from a known state. */
function emptyShop(): DB {
  const db = openDb(':memory:')
  resetDb(db)
  return db
}

function addManager(db: DB) {
  db.prepare('INSERT INTO staff (id, name, role, pin) VALUES (1, ?, ?, ?)').run('Tunde Bello', 'manager', '1357')
}

function addProduct(db: DB, priceKobo: number): number {
  db.prepare(
    `INSERT INTO products (sku, name, category, price_kobo, reorder_level, stock_on_hand, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  ).run('IND-70', 'Indomie Chicken 70g', 'Provisions', priceKobo, 40, new Date().toISOString())
  return (db.prepare('SELECT id FROM products WHERE sku = ?').get('IND-70') as { id: number }).id
}

/** Receive a batch the same way the stock-receiving flow writes one. */
function receiveStock(db: DB, productId: number, qty: number) {
  db.prepare(
    `INSERT INTO batches (product_id, batch_no, expiry_date, qty_received, qty_remaining, cost_kobo, received_at, received_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
  ).run(productId, 'B-0001', addDays(shopDate(), 200), qty, qty, 20000, new Date().toISOString())
}

describe('counter catalogue freshness', () => {
  beforeEach(() => {
    const db = emptyShop()
    addManager(db)
    testState.db = db
  })

  it('shows the price saved on the product page after the counter catalogue is reloaded', async () => {
    const db = testState.db
    const id = addProduct(db, 25000)
    const counter = counterStore()

    await counter.refreshCatalogue()
    expect(counter.getCatalogue().find((p) => p.id === id)?.priceKobo).toBe(25000)

    updateProduct(db, id, {
      sku: 'IND-70',
      name: 'Indomie Chicken 70g',
      category: 'Provisions',
      priceKobo: 27000,
      reorderLevel: 40,
    })

    await counter.refreshCatalogue()
    expect(counter.getCatalogue().find((p) => p.id === id)?.priceKobo).toBe(27000)
  })

  it('shows received stock as sellable after the counter catalogue is reloaded', async () => {
    const db = testState.db
    const id = addProduct(db, 25000)
    const counter = counterStore()

    await counter.refreshCatalogue()
    expect(counter.getCatalogue().find((p) => p.id === id)?.sellable).toBe(0)

    receiveStock(db, id, 5)

    await counter.refreshCatalogue()
    expect(counter.getCatalogue().find((p) => p.id === id)?.sellable).toBe(5)
  })
})
