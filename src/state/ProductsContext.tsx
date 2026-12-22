import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { api } from '../api/client'
import type { CounterProduct } from '../api/types'
import { createCatalogueStore, type CatalogueItem } from './catalogue'
import { useAuth } from './AuthContext'

export type { CatalogueItem } from './catalogue'

interface ProductsState {
  products: CatalogueItem[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const ProductsContext = createContext<ProductsState | null>(null)

/**
 * The whole catalogue, loaded once after sign-in so the counter can search
 * instantly while a customer is waiting.
 */
export function ProductsProvider({ children }: { children: ReactNode }) {
  const { staff } = useAuth()
  const [store] = useState(() => createCatalogueStore(() => api<CounterProduct[]>('/products/catalogue')))
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)

  const refresh = useCallback(() => store.refresh(), [store])

  useEffect(() => {
    if (staff) void store.refresh()
  }, [staff, store])

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void store.refresh()
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [store])

  const value = useMemo(
    () => ({ products: snapshot.products, loading: snapshot.loading, error: snapshot.error, refresh }),
    [snapshot, refresh],
  )
  return <ProductsContext value={value}>{children}</ProductsContext>
}

export function useProducts() {
  const value = use(ProductsContext)
  if (!value) throw new Error('useProducts must be used inside ProductsProvider')
  return value
}
