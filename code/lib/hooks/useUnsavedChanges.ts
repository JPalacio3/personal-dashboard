"use client"

import { useEffect, useCallback, useState, useRef } from "react"

/**
 * Hook that guards against accidental navigation when a form has unsaved changes.
 *
 * Handles:
 * - Browser close/refresh (beforeunload)
 * - Browser back button in SPA (popstate + history trick)
 * - Programmatic navigation (via requestNavigation callback)
 */
export function useUnsavedChanges(isDirty: boolean) {
  const [showDialog, setShowDialog] = useState(false)
  const pendingNavRef = useRef<(() => void) | null>(null)
  const guardActiveRef = useRef(false)

  // beforeunload — handles browser close/refresh
  useEffect(() => {
    if (!isDirty) return

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [isDirty])

  // popstate — handles browser back button in SPA
  useEffect(() => {
    if (!isDirty) {
      guardActiveRef.current = false
      return
    }

    // Push a guard entry so the back button hits it first
    if (!guardActiveRef.current) {
      window.history.pushState({ unsavedGuard: true }, "")
      guardActiveRef.current = true
    }

    const handler = () => {
      // The user pressed back and popped our guard entry
      setShowDialog(true)
      // Re-push the guard so subsequent back presses are also caught
      window.history.pushState({ unsavedGuard: true }, "")
    }

    window.addEventListener("popstate", handler)
    return () => {
      window.removeEventListener("popstate", handler)
    }
  }, [isDirty])

  // Clean up the guard history entry when form becomes clean
  useEffect(() => {
    if (!isDirty && guardActiveRef.current) {
      // Pop the guard entry we pushed
      window.history.back()
      guardActiveRef.current = false
    }
  }, [isDirty])

  /**
   * Call this instead of directly navigating.
   * If the form is dirty, the confirmation dialog is shown.
   * If clean, the callback runs immediately.
   */
  const requestNavigation = useCallback(
    (navigateFn: () => void) => {
      if (isDirty) {
        pendingNavRef.current = navigateFn
        setShowDialog(true)
      } else {
        navigateFn()
      }
    },
    [isDirty]
  )

  const confirmNavigation = useCallback(() => {
    setShowDialog(false)
    // Pop the guard entry before navigating
    if (guardActiveRef.current) {
      guardActiveRef.current = false
    }
    const nav = pendingNavRef.current
    pendingNavRef.current = null
    if (nav) {
      nav()
    } else {
      // Came from popstate (back button) — go back for real
      // We need to go back twice: once to undo the re-push, once for the actual back
      window.history.go(-2)
    }
  }, [])

  const cancelNavigation = useCallback(() => {
    setShowDialog(false)
    pendingNavRef.current = null
  }, [])

  return {
    showDialog,
    requestNavigation,
    confirmNavigation,
    cancelNavigation,
  }
}
