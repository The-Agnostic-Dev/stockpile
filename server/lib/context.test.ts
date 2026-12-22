import { beforeAll, describe, expect, it } from 'vitest'
import { currentStaff, setCurrentStaff } from './context.ts'
import { openDb } from '../db.ts'
import { seedDemo } from '../seed.ts'
import { signIn } from '../services/staff.ts'
import { createApi } from '../app.ts'
import { addDays, shopDate } from './dates.ts'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface CashierTotal {
  name: string
  count: number
  totalKobo: number
}

interface DailyReport {
  byCashier: CashierTotal[]
}

function requestHeaders(token: string) {
  return {
    'Content-Type': 'application/json',
    Cookie: `session=${token}; token=${token}; staff=${token}; stockpile_session=${token}`,
    Authorization: `Bearer ${token}`,
  }
}

function delayedJsonRequest(path: string, body: unknown, token: string, delayMs: number) {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      setTimeout(() => {
        controller.enqueue(encoder.encode(JSON.stringify(body)))
        controller.close()
      }, delayMs)
    },
  })
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: requestHeaders(token),
    body: stream,
    duplex: 'half',
  } as unknown as RequestInit)
}

describe('request staff context', () => {
  let db: ReturnType<typeof openDb>
  let app: ReturnType<typeof createApi>
  let bisiToken: string
  let musaToken: string
  let tundeToken: string
  let evaProductId: number
  let today: string

  beforeAll(() => {
    db = openDb(':memory:')
    seedDemo(db)
    app = createApi(db)

    bisiToken = signIn(db, 3, '2468')!.token
    musaToken = signIn(db, 4, '1122')!.token
    tundeToken = signIn(db, 2, '1357')!.token

    const eva = db.prepare('SELECT id FROM products WHERE sku = ?').get('EVA-75') as
      | { id: number }
      | undefined
    if (!eva) throw new Error('EVA-75 is missing from the seed data')
    evaProductId = eva.id
    today = shopDate()
  })

  it('overlapping requests keep their own signed-in staff', async () => {
    const reportBefore = await getReport()

    const saleBody = {
      paymentMethod: 'cash',
      lines: [{ productId: evaProductId, qty: 1 }],
    }
    const receiptBody = {
      batchNo: 'EVA-75-TEST',
      expiryDate: addDays(today, 365),
      qty: 12,
      costKobo: 15000,
    }

    const tundeReceipt = app.request(
      delayedJsonRequest(`/products/${evaProductId}/batches`, receiptBody, tundeToken, 80),
    )
    await wait(5)
    const bisiSale = app.request(delayedJsonRequest('/sales', saleBody, bisiToken, 40))
    await wait(5)
    const musaSale = app.request(delayedJsonRequest('/sales', saleBody, musaToken, 20))

    const [receiptResponse, bisiResponse, musaResponse] = await Promise.all([
      tundeReceipt,
      bisiSale,
      musaSale,
    ])

    expect(bisiResponse.status).toBe(201)
    expect(musaResponse.status).toBe(201)
    expect(receiptResponse.status).toBe(201)

    const [bisiReceipt, musaReceipt] = await Promise.all([
      bisiResponse.text(),
      musaResponse.text(),
    ])
    expect(bisiReceipt).toContain('Bisi Adewale')
    expect(musaReceipt).toContain('Musa Ibrahim')

    const batch = db
      .prepare(
        'SELECT s.name AS received_by FROM batches b JOIN staff s ON s.id = b.received_by WHERE b.product_id = ? ORDER BY b.id DESC LIMIT 1',
      )
      .get(evaProductId) as { received_by: string } | undefined
    expect(batch?.received_by).toBe('Tunde Bello')

    const reportAfter = await getReport()
    const bisiBefore = cashierTotal(reportBefore, 'Bisi Adewale')
    const musaBefore = cashierTotal(reportBefore, 'Musa Ibrahim')

    expect(cashierTotal(reportAfter, 'Bisi Adewale')).toMatchObject({
      name: 'Bisi Adewale',
      count: bisiBefore.count + 1,
      totalKobo: bisiBefore.totalKobo + 20000,
    })
    expect(cashierTotal(reportAfter, 'Musa Ibrahim')).toMatchObject({
      name: 'Musa Ibrahim',
      count: musaBefore.count + 1,
      totalKobo: musaBefore.totalKobo + 20000,
    })
  })

  it('throws when nobody is signed in', () => {
    setCurrentStaff(null)

    expect(() => currentStaff()).toThrow('Please sign in again.')
  })

  function cashierTotal(report: DailyReport, name: string): CashierTotal {
    return report.byCashier.find((row) => row.name === name) ?? { name, count: 0, totalKobo: 0 }
  }

  function getReport(): DailyReport {
    const byCashier = db
      .prepare(
        `SELECT staff.name AS name, COUNT(*) AS count, COALESCE(SUM(sales.total_kobo), 0) AS totalKobo
         FROM sales
         JOIN staff ON staff.id = sales.cashier_id
         WHERE sales.voided_at IS NULL
         GROUP BY staff.id, staff.name`,
      )
      .all() as CashierTotal[]
    return { byCashier }
  }
})
