"use client"

import { useEffect, useState, useCallback, useRef } from "react"

/**
 * Hook that ensures inputs inside a fixed fullscreen dialog remain visible
 * when the mobile virtual keyboard opens.
 *
 * Two root causes addressed:
 *
 * 1. With `interactiveWidget: 'overlays-content'` in the viewport meta,
 *    the keyboard overlays content without resizing the viewport. `100dvh`
 *    stays the same and `overflow-y-auto` has no extra room to scroll.
 *    → Fix: add padding-bottom to create scroll room.
 *
 * 2. `scrollIntoView` inside `position: fixed; overflow-y: auto` containers
 *    may scroll the body/html instead of the overflow container on some
 *    Chromium-based browsers (Brave, Edge, etc).
 *    → Fix: use manual `container.scrollBy()` instead.
 *
 * 3. Radix Dialog renders via Portal — a useRef may be null when the effect
 *    runs because the Portal hasn't mounted yet.
 *    → Fix: use a callback ref that triggers the effect when the node mounts.
 */
export function useKeyboardAwareScroll(enabled: boolean = true) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [containerReady, setContainerReady] = useState(false)

  const callbackRef = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node
    setContainerReady(!!node)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!enabled || !container) return

    // Only apply on mobile (< 640px matches Tailwind's sm breakpoint)
    if (window.innerWidth >= 640) return

    // Add padding-bottom so there's always enough room to scroll past the keyboard.
    // 50vh covers even the tallest mobile keyboards.
    container.style.paddingBottom = "50vh"

    const scrollToElement = (target: HTMLElement) => {
      // Calculate target position relative to the container's visible area
      const targetRect = target.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()

      // Where the target currently is inside the container's visible region
      const currentRelativeTop = targetRect.top - containerRect.top

      // Where we want it: upper third of the container (above the keyboard)
      const desiredPosition = container.clientHeight / 3

      // Scroll delta: positive = scroll down, negative = scroll up
      const delta = currentRelativeTop - desiredPosition

      if (Math.abs(delta) > 10) {
        container.scrollBy({ top: delta, behavior: "smooth" })
      }
    }

    // On focus of inputs/textareas, scroll them into view after keyboard settles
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

    container.addEventListener("focusin", handleFocusIn)

    // Also re-scroll on viewport resize (keyboard open/close on supporting browsers)
    const vv = window.visualViewport
    const handleViewportResize = () => {
      const active = document.activeElement as HTMLElement | null
      if (active && container.contains(active)) {
        scrollToElement(active)
      }
    }
    vv?.addEventListener("resize", handleViewportResize)

    return () => {
      container.removeEventListener("focusin", handleFocusIn)
      vv?.removeEventListener("resize", handleViewportResize)
      container.style.paddingBottom = ""
    }
  }, [enabled, containerReady])

  return callbackRef
}
