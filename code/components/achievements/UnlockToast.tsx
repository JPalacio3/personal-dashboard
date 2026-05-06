"use client"

import { useEffect, useState } from "react"
import type { UnlockedAchievement } from "./AchievementToastProvider"

const VISIBLE_MS = 5_000

export default function UnlockToast({
  achievement,
  onDismiss,
}: {
  achievement: UnlockedAchievement
  onDismiss: () => void
}) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const enter = requestAnimationFrame(() => setVisible(true))
    const dismissTimer = setTimeout(() => setVisible(false), VISIBLE_MS)
    const removeTimer = setTimeout(onDismiss, VISIBLE_MS + 300)
    return () => {
      cancelAnimationFrame(enter)
      clearTimeout(dismissTimer)
      clearTimeout(removeTimer)
    }
  }, [onDismiss])

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto w-full max-w-sm rounded-xl border border-amber-300/40 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 p-[1px] shadow-2xl transition-all duration-300 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
    >
      <div className="flex items-center gap-3 rounded-[11px] bg-gray-950/95 px-4 py-3 text-white">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-3xl ring-2 ring-amber-300/40">
          {achievement.icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            Logro desbloqueado
          </p>
          <p className="truncate text-sm font-bold">{achievement.name}</p>
          <p className="truncate text-xs text-gray-300">{achievement.description}</p>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Cerrar"
          className="shrink-0 rounded-md p-1 text-gray-400 transition hover:bg-white/10 hover:text-white"
        >
          <span aria-hidden className="block h-4 w-4">
            <svg viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </span>
        </button>
      </div>
    </div>
  )
}
