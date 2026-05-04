"use client"

import { useEffect, useRef, useCallback } from "react"

/**
 * Hook that ensures inputs inside page-level forms remain visible
 * when the mobile virtual keyboard opens.
 *
 * Unlike `useKeyboardAwareScroll` (which handles `position: fixed` containers
 * with manual `scrollBy`), this hook works with the normal page/body scroll
 * and uses `scrollIntoView` — which works correctly outside fixed containers.
 *
 * Usage:
 *   const formRef = usePageKeyboardScroll()
 *   <form ref={formRef} ...>
 */
export function usePageKeyboardScroll() {
  const formRef = useRef<HTMLFormElement | null>(null)

  const callbackRef = useCallback((node: HTMLFormElement | null) => {
    formRef.current = node
  }, [])

  useEffect(() => {
    const form = formRef.current
    if (!form) return

    // Only apply on mobile (< 640px matches Tailwind's sm breakpoint)
    if (window.innerWidth >= 640) return

    const scrollToElement = (target: HTMLElement) => {
      target.scrollIntoView({ behavior: "smooth", block: "center" })
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement
      const isInteractive =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.getAttribute("role") === "combobox"

      if (!isInteractive) return

      // Two attempts: keyboard animation takes ~250-350ms on most devices
      setTimeout(() => scrollToElement(target), 150)
      setTimeout(() => scrollToElement(target), 400)
    }

    form.addEventListener("focusin", handleFocusIn)

    return () => {
      form.removeEventListener("focusin", handleFocusIn)
    }
  }, [])

  return callbackRef
}
