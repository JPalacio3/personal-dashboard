"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import UnlockToast from "./UnlockToast"

export interface UnlockedAchievement {
  id: string
  code: string
  name: string
  description: string
  icon: string
  category: string
}

interface AchievementToastContextValue {
  /**
   * Notify the provider about freshly-unlocked achievements (typically called
   * from a form's onSuccess after a server action returns them).
   */
  notify: (achievements: UnlockedAchievement[]) => void
}

const AchievementToastContext = createContext<AchievementToastContextValue | null>(null)

const POLL_INTERVAL_MS = 60_000

export function useAchievementToast(): AchievementToastContextValue {
  const ctx = useContext(AchievementToastContext)
  if (!ctx) {
    // Fail open — call sites are not required to be inside the provider.
    return { notify: () => {} }
  }
  return ctx
}

export default function AchievementToastProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [queue, setQueue] = useState<UnlockedAchievement[]>([])
  const seenIdsRef = useRef<Set<string>>(new Set())

  const enqueue = useCallback((items: UnlockedAchievement[]) => {
    if (items.length === 0) return
    setQueue((prev) => {
      const next = [...prev]
      for (const item of items) {
        if (seenIdsRef.current.has(item.id)) continue
        seenIdsRef.current.add(item.id)
        next.push(item)
      }
      return next
    })
  }, [])

  const dismiss = useCallback((id: string) => {
    setQueue((prev) => prev.filter((a) => a.id !== id))
  }, [])

  // Poll the server for unlocks that came from triggers we couldn't capture
  // synchronously (e.g. cron jobs once B2 ships, or unlocks from a redirect).
  useEffect(() => {
    let cancelled = false

    const poll = async () => {
      try {
        const res = await fetch("/api/achievements/pending", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as { unlocks: UnlockedAchievement[] }
        if (!cancelled && Array.isArray(data.unlocks)) enqueue(data.unlocks)
      } catch {
        // network errors are silent — we'll retry on next poll
      }
    }

    poll()
    const interval = setInterval(poll, POLL_INTERVAL_MS)
    const onFocus = () => poll()
    window.addEventListener("focus", onFocus)
    return () => {
      cancelled = true
      clearInterval(interval)
      window.removeEventListener("focus", onFocus)
    }
  }, [enqueue])

  return (
    <AchievementToastContext.Provider value={{ notify: enqueue }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {queue.map((achievement) => (
          <UnlockToast
            key={achievement.id}
            achievement={achievement}
            onDismiss={() => dismiss(achievement.id)}
          />
        ))}
      </div>
    </AchievementToastContext.Provider>
  )
}
