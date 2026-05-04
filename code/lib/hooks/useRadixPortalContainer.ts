"use client"

import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const getSnapshot = () => document.getElementById("radix-portal-root")
const getServerSnapshot = () => null

/**
 * Returns the `#radix-portal-root` element from the dashboard layout, or null
 * during SSR / before mount. Replaces the legacy `useState + useEffect` pattern
 * (which trips React 19's `react-hooks/set-state-in-effect`) with the canonical
 * `useSyncExternalStore` snapshot pattern.
 */
export function useRadixPortalContainer(): HTMLElement | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
