"use client"

import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const getSnapshot = () => true
const getServerSnapshot = () => false

/**
 * Returns false during SSR / before hydration, true once mounted on the client.
 * Replaces the legacy `useState(false) + useEffect(() => setMounted(true))`
 * pattern (which trips React 19's `react-hooks/set-state-in-effect`) using the
 * canonical `useSyncExternalStore` snapshot pattern.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
