"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronDownIcon, ChevronUpIcon, SparklesIcon } from "@heroicons/react/24/outline"
import type { LifeScoreBreakdown, WeeklyLifeScore } from "@/lib/nutrition/life-score"

interface LifeScoreCardProps {
  /** Pre-rendered card hides the link to /score (used as the destination). */
  hideViewMore?: boolean
}

const DIMENSION_LABELS: Record<keyof Omit<LifeScoreBreakdown, "meta">, string> = {
  foodRatings: "Calidad de alimentos",
  macroAdherence: "Adherencia a macros",
  waterAdherence: "Hidratación",
  mealConsistency: "Consistencia (3+ comidas/día)",
  workoutDays: "Días con entreno",
}

function colorForScore(score: number): { ring: string; text: string; bg: string } {
  if (score >= 75) return { ring: "stroke-emerald-500", text: "text-emerald-600 dark:text-emerald-400", bg: "from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20" }
  if (score >= 50) return { ring: "stroke-amber-500", text: "text-amber-600 dark:text-amber-400", bg: "from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/20" }
  return { ring: "stroke-rose-500", text: "text-rose-600 dark:text-rose-400", bg: "from-rose-50 to-red-50 dark:from-rose-950/30 dark:to-red-950/20" }
}

function ScoreRing({ score, ringClass }: { score: number; ringClass: string }) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference
  return (
    <svg viewBox="0 0 88 88" className="h-24 w-24 -rotate-90">
      <circle
        cx="44"
        cy="44"
        r={radius}
        strokeWidth="6"
        className="fill-none stroke-gray-200 dark:stroke-gray-700"
      />
      <circle
        cx="44"
        cy="44"
        r={radius}
        strokeWidth="6"
        strokeLinecap="round"
        className={`fill-none ${ringClass} transition-all duration-700`}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  )
}

function DimensionBar({ label, value }: { label: string; value: number }) {
  const tone = value >= 75 ? "bg-emerald-500" : value >= 50 ? "bg-amber-500" : "bg-rose-500"
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-600 dark:text-gray-400">{label}</span>
        <span className="font-semibold text-gray-800 dark:text-gray-200 tabular-nums">{value}</span>
      </div>
      <div className="mt-1 h-1.5 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div className={`h-full ${tone} transition-all duration-500`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

export default function LifeScoreCard({ hideViewMore }: LifeScoreCardProps = {}) {
  const [score, setScore] = useState<WeeklyLifeScore | null>(null)
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch("/api/nutrition/life-score")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.current) return
        setScore(j.current as WeeklyLifeScore)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 animate-pulse">
        <div className="flex items-center gap-4">
          <div className="h-24 w-24 rounded-full bg-gray-200 dark:bg-gray-700" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 bg-gray-200 dark:bg-gray-700 rounded" />
            <div className="h-3 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
          </div>
        </div>
      </div>
    )
  }

  if (!score) {
    return null
  }

  const colors = colorForScore(score.score)
  const dimensions = (Object.keys(DIMENSION_LABELS) as Array<keyof typeof DIMENSION_LABELS>).map(
    (k) => ({
      key: k,
      label: DIMENSION_LABELS[k],
      value: score.breakdown[k] ?? 0,
    }),
  )

  return (
    <div className={`rounded-xl border border-gray-200 dark:border-gray-700 bg-gradient-to-br ${colors.bg} p-5`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          <SparklesIcon className="h-4 w-4 text-orange-500" />
          Life Score · Esta semana
        </div>
        {!hideViewMore && (
          <Link
            href="/dashboard/nutrition/score"
            className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
          >
            Ver historial
          </Link>
        )}
      </div>

      <div className="mt-3 flex items-center gap-5">
        <div className="relative">
          <ScoreRing score={score.score} ringClass={colors.ring} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold ${colors.text} tabular-nums leading-none`}>
              {score.score}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
              / 100
            </span>
          </div>
        </div>
        <div className="flex-1 space-y-2 text-sm">
          {dimensions.slice(0, 3).map((d) => (
            <DimensionBar key={d.key} label={d.label} value={d.value} />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-4 flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
      >
        {expanded ? "Ocultar detalle" : "Ver detalle completo"}
        {expanded ? <ChevronUpIcon className="h-3 w-3" /> : <ChevronDownIcon className="h-3 w-3" />}
      </button>

      {expanded && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {dimensions.map((d) => (
            <DimensionBar key={d.key} label={d.label} value={d.value} />
          ))}
          <div className="col-span-full text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
            {score.breakdown.meta.foodItemCount} alimentos puntuados · {score.breakdown.meta.daysWith3Plus}/7 días con 3+ comidas · {score.breakdown.meta.workoutDaysCount}/7 días con entreno
            {score.breakdown.meta.waterGoalMl
              ? ` · ${score.breakdown.meta.avgWaterMl}/${score.breakdown.meta.waterGoalMl}ml agua promedio`
              : ""}
          </div>
        </div>
      )}
    </div>
  )
}
