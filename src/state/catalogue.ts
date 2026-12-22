import type { CounterProduct } from '../api/types'
import { searchText, type Searchable } from '../lib/search'

export type CatalogueItem = CounterProduct & Searchable

export interface CatalogueSnapshot {
  products: CatalogueItem[]
  loading: boolean
  error: string | null
}

export interface CatalogueStore {
  getSnapshot: () => CatalogueSnapshot
  subscribe: (listener: () => void) => () => void
  refresh: () => Promise<void>
}

export function createCatalogueStore(load: () => Promise<CounterProduct[]>): CatalogueStore {
  let snapshot: CatalogueSnapshot = { products: [], loading: true, error: null }
  let pending: Promise<void> | null = null
  const listeners = new Set<() => void>()

  function publish(next: CatalogueSnapshot) {
    snapshot = next
    for (const listener of listeners) listener()
  }

  function refresh(): Promise<void> {
    if (pending) return pending
    pending = (async () => {
      try {
        const rows = await load()
        publish({
          products: rows.map((p) => ({ ...p, searchText: searchText(p.name, p.sku) })),
          loading: false,
          error: null,
        })
      } catch (err) {
        publish({ ...snapshot, loading: false, error: (err as Error).message })
      } finally {
        pending = null
      }
    })()
    return pending
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    refresh,
  }
}
