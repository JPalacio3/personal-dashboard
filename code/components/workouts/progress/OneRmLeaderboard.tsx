"use client"

import { useEffect, useState } from "react"
import { ArrowTrendingUpIcon, TrophyIcon } from "@heroicons/react/24/outline"

interface LeaderboardRow {
  exerciseTypeId: string
  exerciseTypeName: string
  icon: string | null
  color: string | null
  currentOneRm: number
  firstOneRm: number
  incrementPercent: number
  prCount: number
  latestAchievedAt: string
}

export default function OneRmLeaderboard({ limit = 5 }: { limit?: number }) {
  const [rows, setRows] = useState<LeaderboardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/exercises/one-rm?mode=leaderboard&limit=${limit}`)
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || "Error")
        setRows(json.rows)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [limit])

  if (loading) {
    return (
      <div className="animate-pulse space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-12 bg-gray-200 dark:bg-gray-700 rounded" />
        ))}
      </div>
    )
  }

  if (error) {
    return <p className="text-red-600 text-sm">{error}</p>
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Aún no hay records de 1RM. Registra un workout con peso y reps para empezar.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-2">
        <TrophyIcon className="h-5 w-5 text-yellow-500" />
        <h3 className="font-semibold text-gray-900 dark:text-white">
          Top progreso de 1RM
        </h3>
      </div>
      <ul className="divide-y divide-gray-200 dark:divide-gray-700 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
        {rows.map((row, idx) => (
          <li
            key={row.exerciseTypeId}
            className="flex items-center gap-3 p-3"
          >
            <span className="flex-shrink-0 w-6 text-sm font-mono text-gray-500 dark:text-gray-400">
              #{idx + 1}
            </span>
            {row.icon ? (
              <span className="text-xl flex-shrink-0">{row.icon}</span>
            ) : (
              <span
                className="h-6 w-6 rounded-full flex-shrink-0"
                style={{ backgroundColor: row.color ?? "#94a3b8" }}
              />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 dark:text-white truncate">
                {row.exerciseTypeName}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {row.firstOneRm} → {row.currentOneRm} kg · {row.prCount}{" "}
                {row.prCount === 1 ? "PR" : "PRs"}
              </p>
            </div>
            <div
              className={`flex items-center gap-1 text-sm font-semibold ${
                row.incrementPercent > 0
                  ? "text-green-700 dark:text-green-400"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {row.incrementPercent > 0 && (
                <ArrowTrendingUpIcon className="h-4 w-4" />
              )}
              {row.incrementPercent > 0 ? "+" : ""}
              {row.incrementPercent}%
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
