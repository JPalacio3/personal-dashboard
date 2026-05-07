"use client"

import { useTransition, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { logWaterIntake } from "@/app/dashboard/nutrition/water/actions"

interface WaterTrackerCardProps {
  totalMl: number
  goalMl: number
  /** When false, renders a compact single-row card (e.g. on the nutrition home). */
  compact?: boolean
}

const PRESETS = [
  { ml: 250, label: "+250" },
  { ml: 500, label: "+500" },
  { ml: 750, label: "+750" },
]

export default function WaterTrackerCard({
  totalMl,
  goalMl,
  compact = false,
}: WaterTrackerCardProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const pct = Math.min(100, Math.round((totalMl / Math.max(goalMl, 1)) * 100))
  const remaining = Math.max(0, goalMl - totalMl)

  const log = (amountMl: number) => {
    setError(null)
    startTransition(async () => {
      const result = await logWaterIntake({ amountMl, source: `preset:${amountMl}` })
      if (!result.success) {
        setError(result.error ?? "No se pudo registrar")
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50 p-4 dark:border-sky-900/40 dark:from-sky-950/30 dark:to-blue-950/20">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl" aria-hidden>💧</span>
          <div>
            <p className="text-xs uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Hidratación hoy
            </p>
            <p className="font-mono text-lg font-bold text-gray-900 dark:text-gray-100 tabular-nums">
              {totalMl.toLocaleString("es-MX")} <span className="text-sm text-gray-500">/ {goalMl.toLocaleString("es-MX")} ml</span>
            </p>
          </div>
        </div>
        {!compact && (
          <Link
            href="/dashboard/nutrition/water"
            className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"
          >
            Ver detalle →
          </Link>
        )}
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sky-100 dark:bg-sky-950/40">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
        {pct >= 100 ? "Meta alcanzada 🎉" : `Faltan ${remaining.toLocaleString("es-MX")} ml`}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.ml}
            onClick={() => log(p.ml)}
            disabled={pending}
            className="rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-700 dark:bg-gray-800 dark:text-sky-300 dark:hover:bg-gray-700"
          >
            {p.label} ml
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </div>
  )
}
