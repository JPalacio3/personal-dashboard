"use client"

import { useEffect, useState } from "react"
import { FireIcon, BoltIcon } from "@heroicons/react/24/outline"

interface GoalsResponse {
  goal: {
    calories: number
    protein: number
    carbs: number
    fats: number
    dietPlan: string | null
  } | null
  activePlan: string
  adjustment: {
    adjustment: number
    burned: number
    workoutCount: number
    hasData: boolean
  }
}

const PLAN_LABELS: Record<string, string> = {
  BALANCED: "Balanceado",
  KETO: "Keto",
  MEDITERRANEAN: "Mediterránea",
  HIGH_PROTEIN: "Alta proteína",
  LOW_CARB: "Bajo en carbos",
  VEGAN: "Vegano",
  VEGETARIAN: "Vegetariano",
  CUSTOM: "Personalizado",
}

/**
 * Compact banner shown above the food items section in MealForm. Surfaces:
 *   - Today's NutritionGoal (calories) and active diet plan
 *   - Workout-derived calorie surplus ("workout +400")
 *
 * Renders nothing until data is loaded; renders nothing on errors so the
 * form remains usable.
 */
export default function CaloriesAdjustmentBanner() {
  const [data, setData] = useState<GoalsResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/nutrition/goals/today")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j) return
        setData(j as GoalsResponse)
      })
      .catch(() => {
        /* silent fallback */
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!data) return null

  const adj = data.adjustment.adjustment
  const goal = data.goal
  const planLabel = PLAN_LABELS[data.activePlan] ?? data.activePlan

  // Nothing useful to show: no goal and no workouts.
  if (!goal && adj === 0) return null

  const adjustedCalories = goal ? goal.calories + adj : adj

  return (
    <div className="rounded-md border border-orange-200 dark:border-orange-900/40 bg-orange-50/60 dark:bg-orange-950/20 px-3 py-2 text-xs flex items-center gap-3 flex-wrap">
      {goal ? (
        <span className="flex items-center gap-1 text-gray-700 dark:text-gray-300">
          <FireIcon className="h-3.5 w-3.5 text-orange-500" />
          <span>
            Calorías ajustadas hoy:{" "}
            <span className="font-bold tabular-nums">{adjustedCalories}</span>
            {adj > 0 && (
              <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                ({goal.calories} + {adj})
              </span>
            )}
          </span>
        </span>
      ) : (
        adj > 0 && (
          <span className="flex items-center gap-1 text-gray-700 dark:text-gray-300">
            <FireIcon className="h-3.5 w-3.5 text-orange-500" />
            Sin meta hoy ·{" "}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              +{adj} kcal por entreno
            </span>
          </span>
        )
      )}
      {data.adjustment.workoutCount > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/50 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
          <BoltIcon className="h-3 w-3" />
          {data.adjustment.workoutCount} entreno{data.adjustment.workoutCount === 1 ? "" : "s"}
        </span>
      )}
      <span className="ml-auto text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Plan: {planLabel}
      </span>
    </div>
  )
}
