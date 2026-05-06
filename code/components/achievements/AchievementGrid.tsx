"use client"

import { useMemo, useState } from "react"
import AchievementCard, { type AchievementCardData } from "./AchievementCard"

const CATEGORY_LABELS: Record<string, string> = {
  ALL: "Todos",
  GENERAL: "General",
  GYM_VOLUME: "Gym",
  GYM_STREAK: "Rachas",
  GYM_PR: "PRs",
  CARDIO_DISTANCE: "Cardio",
  CARDIO_PACE: "Velocidad",
  NUTRITION_STREAK: "Nutrición",
  NUTRITION_GOAL_HIT: "Metas nutri",
  FINANCE_BUDGET_HIT: "Finanzas",
  FAMILY_EVENT_HOST: "Familia",
}

export default function AchievementGrid({
  achievements,
}: {
  achievements: AchievementCardData[]
}) {
  const [active, setActive] = useState<string>("ALL")

  const categories = useMemo(() => {
    const present = Array.from(new Set(achievements.map((a) => a.category)))
    return ["ALL", ...present]
  }, [achievements])

  const filtered = useMemo(() => {
    if (active === "ALL") return achievements
    return achievements.filter((a) => a.category === active)
  }, [achievements, active])

  const totalUnlocked = achievements.filter((a) => a.unlocked).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-gray-600 dark:text-gray-400">
          <span className="font-semibold text-gray-900 dark:text-gray-100">
            {totalUnlocked}
          </span>{" "}
          / {achievements.length} desbloqueados
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActive(cat)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              active === cat
                ? "bg-amber-500 text-white shadow-sm"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            }`}
          >
            {CATEGORY_LABELS[cat] ?? cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800/50">
          Sin logros en esta categoría todavía.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((a) => (
            <AchievementCard key={a.id} achievement={a} />
          ))}
        </div>
      )}
    </div>
  )
}
