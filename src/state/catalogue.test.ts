import { describe, expect, it } from 'vitest'
import { openDb, resetDb, type DB } from '../../server/db.ts'
import { addDays, shopDate } from '../../server/lib/dates.ts'
import { counterCatalogue, updateProduct } from '../../server/services/products.ts'

/** A fresh, empty shop database so each test starts from a known state. */
function emptyShop(): DB {
  const db = openDb(':memory:')
  resetDb(db)
  return db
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
  it('shows the price saved on the product page after the catalogue is reloaded', () => {
    const db = emptyShop()
    const id = addProduct(db, 30000)

    expect(counterCatalogue(db).find((p) => p.id === id)?.priceKobo).toBe(30000)

    updateProduct(db, id, {
      sku: 'IND-70',
      name: 'Indomie Chicken 70g',
      category: 'Provisions',
      priceKobo: 27000,
      reorderLevel: 40,
    })

    expect(counterCatalogue(db).find((p) => p.id === id)?.priceKobo).toBe(27000)
  })

  it('shows received stock as sellable after the catalogue is reloaded', () => {
    const db = emptyShop()
    const id = addProduct(db, 25000)

    expect(counterCatalogue(db).find((p) => p.id === id)?.sellable).toBe(0)

    receiveStock(db, id, 5)

    expect(counterCatalogue(db).find((p) => p.id === id)?.sellable).toBe(5)
  })
})
