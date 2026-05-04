import { useEffect, useState, useCallback, useRef } from 'react'
import { CatalogType, ComboboxSearchResult } from '@/lib/catalog/types'

interface UseComboboxSearchOptions {
  debounceMs?: number
  minLength?: number
  parentId?: string | null
  enableCache?: boolean
}

export function useComboboxSearch(
  catalogType: CatalogType,
  options: UseComboboxSearchOptions = {}
) {
  const {
    debounceMs = 300,
    minLength = 2,
    parentId = null,
    enableCache = true
  } = options

  const [query, setQuery] = useState('')
  // Raw fetch state. Display layer below derives "empty when query is too short"
  // so the effect never has to setState synchronously to reset the UI.
  const [rawResults, setRawResults] = useState<ComboboxSearchResult[]>([])
  const [rawError, setRawError] = useState<string | null>(null)
  const [rawLoading, setRawLoading] = useState(false)
  const [hasMore, setHasMore] = useState(false)

  const abortControllerRef = useRef<AbortController | null>(null)
  const cacheRef = useRef<Map<string, ComboboxSearchResult[]>>(new Map())

  const isQueryValid = query.length >= minLength

  // Debounced fetch: only fires when query is long enough; cleanup cancels both
  // the debounce timer and any in-flight request.
  useEffect(() => {
    if (!isQueryValid) return

    const cacheKey = `${catalogType}:${query}:${parentId || 'null'}`
    if (enableCache && cacheRef.current.has(cacheKey)) {
      setRawResults(cacheRef.current.get(cacheKey)!)
      setRawLoading(false)
      return
    }

    const timer = setTimeout(async () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      abortControllerRef.current = new AbortController()
      setRawLoading(true)
      setRawError(null)

      try {
        const params = new URLSearchParams({
          q: query,
          catalogType,
          limit: '20'
        })
        if (parentId) params.append('parentId', parentId)

        const response = await fetch(`/api/catalog/search?${params}`, {
          signal: abortControllerRef.current.signal
        })

        if (!response.ok) {
          throw new Error('Search failed')
        }

        const data = await response.json()
        setRawResults(data.results || [])
        setHasMore(data.hasMore || false)

        if (enableCache) {
          cacheRef.current.set(cacheKey, data.results || [])
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // expected on rapid retype; ignore
        } else {
          setRawError(err instanceof Error ? err.message : 'Search error')
          setRawResults([])
        }
      } finally {
        setRawLoading(false)
      }
    }, debounceMs)

    return () => clearTimeout(timer)
  }, [query, catalogType, parentId, minLength, debounceMs, enableCache, isQueryValid])

  const clearCache = useCallback(() => {
    cacheRef.current.clear()
  }, [])

  // Derived display state: when the query is too short to fetch, surface a clean
  // empty/no-error/idle view without writing to state.
  const results = isQueryValid ? rawResults : []
  const error = isQueryValid ? rawError : null
  const loading = isQueryValid && rawLoading

  return {
    query,
    setQuery,
    results,
    loading,
    error,
    hasMore: isQueryValid ? hasMore : false,
    clearCache
  }
}
