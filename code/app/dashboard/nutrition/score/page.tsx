import Link from "next/link"
import { requireAuth } from "@/lib/auth/utils"
import { computeWeeklyScore, getLifeScoreHistory } from "@/lib/nutrition/life-score"
import LifeScoreCard from "@/components/nutrition/score/LifeScoreCard"
import LifeScoreHistoryChart from "@/components/nutrition/score/LifeScoreHistoryChart"

export const dynamic = "force-dynamic"

const DIMENSION_LABEL: Record<string, string> = {
  foodRatings: "Calidad de alimentos",
  macroAdherence: "Adherencia a macros",
  waterAdherence: "Hidratación",
  mealConsistency: "Consistencia (3+ comidas/día)",
  workoutDays: "Días con entreno",
}

const DIMENSION_HINT: Record<string, string> = {
  foodRatings: "Promedio del rating de los alimentos que registraste esta semana.",
  macroAdherence: "Qué tan cerca estuvieron tus macros del goal del día.",
  waterAdherence: "Porcentaje de cumplimiento del goal diario de agua.",
  mealConsistency: "Días de la semana con al menos 3 comidas registradas.",
  workoutDays: "Días con al menos un workout registrado.",
}

export default async function NutritionScorePage() {
  const user = await requireAuth()
  const [current, history] = await Promise.all([
    computeWeeklyScore(user.id),
    getLifeScoreHistory(user.id, 12),
  ])

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Life Score</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Puntaje semanal de salud combinando alimentación, hidratación, consistencia y entrenos.
          </p>
        </div>
        <Link
          href="/dashboard/nutrition"
          className="text-sm text-orange-600 hover:underline dark:text-orange-400"
        >
          ← Nutrición
        </Link>
      </div>

      <LifeScoreCard hideViewMore />

      <LifeScoreHistoryChart history={history} />

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
          Cómo se calcula
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {(Object.keys(DIMENSION_LABEL) as Array<keyof typeof DIMENSION_LABEL>).map((k) => {
            const breakdown = current.breakdown as unknown as Record<string, number>
            const value = breakdown[k] ?? 0
            return (
              <li
                key={k}
                className="rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-800 dark:text-gray-200">
                    {DIMENSION_LABEL[k]}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-orange-600 dark:text-orange-400">
                    {value}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{DIMENSION_HINT[k]}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
