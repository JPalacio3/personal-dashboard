import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import MealList from "@/components/nutrition/MealList"
import FloatingActionButton from "@/components/ui/FloatingActionButton"
import WaterTrackerCard from "@/components/nutrition/water/WaterTrackerCard"
import { getDailyTotal, getOrCreateWaterGoal } from "@/lib/nutrition/water"

export default async function NutritionPage() {
  const user = await requireAuth()

  const [meals, goal, todayTotal] = await Promise.all([
    prisma.meal.findMany({
      where: { userId: user.id },
      include: { foodItems: true },
      orderBy: { date: "desc" },
    }),
    getOrCreateWaterGoal(user.id),
    getDailyTotal(user.id),
  ])

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Nutrición</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">Rastrea tus comidas y objetivos nutricionales</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/nutrition/water"
              className="px-4 py-2 border border-sky-600 text-sky-600 dark:text-sky-400 dark:border-sky-400 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-900/20 transition"
            >
              Hidratación
            </Link>
            <Link
              href="/dashboard/nutrition/body"
              className="px-4 py-2 border border-emerald-600 text-emerald-600 dark:text-emerald-400 dark:border-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition"
            >
              Composición
            </Link>
            <Link
              href="/dashboard/nutrition/score"
              className="px-4 py-2 border border-orange-600 text-orange-600 dark:text-orange-400 dark:border-orange-400 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-900/20 transition"
            >
              Life Score
            </Link>
            <Link
              href="/dashboard/nutrition/plans"
              className="px-4 py-2 border border-violet-600 text-violet-600 dark:text-violet-400 dark:border-violet-400 rounded-lg hover:bg-violet-50 dark:hover:bg-violet-900/20 transition"
            >
              Planes
            </Link>
            <Link
              href="/dashboard/nutrition/progress"
              className="px-4 py-2 border border-orange-600 text-orange-600 dark:text-orange-400 dark:border-orange-400 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-900/20 transition"
            >
              Ver Progreso
            </Link>
          </div>
        </div>

        <div className="mb-6">
          <WaterTrackerCard totalMl={todayTotal} goalMl={goal.dailyGoalMl} />
        </div>

        <MealList meals={meals} />

        {/* FAB */}
        <FloatingActionButton href="/dashboard/nutrition/new" title="Registrar Comida" color="bg-orange-600 hover:bg-orange-700" />
      </div>
    </div>
  )
}
