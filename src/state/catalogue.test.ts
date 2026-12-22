import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb, resetDb, type DB } from '../../server/db.ts'
import { addDays, shopDate } from '../../server/lib/dates.ts'
import { updateProduct } from '../../server/services/products.ts'
import { Counter } from '../pages/Counter'
import { ProductsProvider, useProducts } from './ProductsContext'

type HookSession = {
  slots: unknown[]
  cursor: number
  effects: (() => unknown)[]
}

const testState = vi.hoisted(() => ({
  db: null as unknown as DB,
  active: null as HookSession | null,
}))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  const session = () => {
    if (!testState.active) throw new Error('hook used outside a test render')
    return testState.active
  }
  const changed = (before: unknown[] | undefined, after: unknown[] | undefined) =>
    !before || !after || before.length !== after.length || after.some((value, index) => !Object.is(value, before[index]))

  return {
    ...actual,
    createContext: (initialValue: unknown) => ({ __context: true, current: initialValue }),
    use: (context: { current: unknown }) => context.current,
    useState: (initialValue: unknown) => {
      const current = session()
      const index = current.cursor++
      if (!(index in current.slots)) {
        current.slots[index] = typeof initialValue === 'function' ? initialValue() : initialValue
      }
      const setValue = (value: unknown) => {
        current.slots[index] = typeof value === 'function' ? value(current.slots[index]) : value
      }
      return [current.slots[index], setValue]
    },
    useEffect: (effect: () => unknown, dependencies: unknown[]) => {
      const current = session()
      const index = current.cursor++
      const previous = current.slots[index] as { dependencies: unknown[] } | undefined
      if (changed(previous?.dependencies, dependencies)) current.effects.push(effect)
      current.slots[index] = { dependencies }
    },
    useMemo: (factory: () => unknown, dependencies: unknown[]) => {
      const current = session()
      const index = current.cursor++
      const previous = current.slots[index] as { dependencies: unknown[]; value: unknown } | undefined
      if (!previous || changed(previous.dependencies, dependencies)) {
        current.slots[index] = { dependencies, value: factory() }
      }
      return (current.slots[index] as { value: unknown }).value
    },
    useCallback: (callback: unknown, dependencies: unknown[]) => {
      const current = session()
      const index = current.cursor++
      const previous = current.slots[index] as { dependencies: unknown[]; value: unknown } | undefined
      if (!previous || changed(previous.dependencies, dependencies)) {
        current.slots[index] = { dependencies, value: callback }
      }
      return (current.slots[index] as { value: unknown }).value
    },
    useSyncExternalStore: (subscribe: (listener: () => void) => () => void, getSnapshot: () => unknown) => {
      const current = session()
      const index = current.cursor++
      if (!(index in current.slots)) {
        current.slots[index] = {
          snapshot: getSnapshot(),
          unsubscribe: subscribe(() => {
            ;(current.slots[index] as { snapshot: unknown }).snapshot = getSnapshot()
          }),
        }
      }
      const state = current.slots[index] as { snapshot: unknown }
      state.snapshot = getSnapshot()
      return state.snapshot
    },
  }
})

vi.stubGlobal('window', {
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
})
vi.stubGlobal('document', {
  visibilityState: 'visible',
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
})

vi.mock('react/jsx-runtime', () => {
  const element = (type: unknown, props: { value?: unknown }) => {
    if (typeof type === 'object' && type !== null && '__context' in type) {
      ;(type as unknown as { current: unknown }).current = props.value
    }
    return { type, props }
  }
  return { jsx: element, jsxs: element, Fragment: Symbol('Fragment') }
})

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ staff: { id: 1, name: 'Tunde Bello', role: 'manager' } }),
}))

vi.mock('react-router', () => ({
  useNavigate: () => () => {},
}))

vi.mock('../api/client', () => ({
  api: async (path: string) => {
    if (path !== '/products/catalogue') throw new Error(`Unexpected test request: ${path}`)
    const { counterCatalogue } = await import('../../server/services/products.ts')
    return counterCatalogue(testState.db)
  },
}))

function hookSession(): HookSession {
  return { slots: [], cursor: 0, effects: [] }
}

async function renderComponent<Props>(Component: (props: Props) => unknown, props: Props, current: HookSession) {
  testState.active = current
  current.cursor = 0
  try {
    Component(props)
  } finally {
    testState.active = null
  }
  const effects = current.effects.splice(0)
  for (const effect of effects) await effect()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

async function openCounter(provider: HookSession) {
  const counter = hookSession()
  await renderComponent(ProductsProvider, { children: null }, provider)
  await renderComponent(Counter, {}, counter)
  await renderComponent(ProductsProvider, { children: null }, provider)
  await renderComponent(Counter, {}, counter)
  return useProducts().products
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
    const provider = hookSession()

    const initial = await openCounter(provider)
    expect(initial.find((product) => product.id === id)?.priceKobo).toBe(25000)

    updateProduct(db, id, {
      sku: 'IND-70',
      name: 'Indomie Chicken 70g',
      category: 'Provisions',
      priceKobo: 27000,
      reorderLevel: 40,
    })

    const reopened = await openCounter(provider)
    expect(reopened.find((product) => product.id === id)?.priceKobo).toBe(27000)
  })

  it('shows received stock as sellable after the counter catalogue is reloaded', async () => {
    const db = testState.db
    const id = addProduct(db, 25000)
    const provider = hookSession()

    const initial = await openCounter(provider)
    expect(initial.find((product) => product.id === id)?.sellable).toBe(0)

    receiveStock(db, id, 5)

    const reopened = await openCounter(provider)
    expect(reopened.find((product) => product.id === id)?.sellable).toBe(5)
  })
})
