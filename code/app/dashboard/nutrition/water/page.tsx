import Link from "next/link"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import {
  getDailyHistory,
  getDailyTotal,
  getOrCreateWaterGoal,
  getWeeklyAvg,
} from "@/lib/nutrition/water"
import WaterTrackerCard from "@/components/nutrition/water/WaterTrackerCard"
import WaterHistoryChart from "@/components/nutrition/water/WaterHistoryChart"
import WaterGoalForm from "@/components/nutrition/water/WaterGoalForm"
import WaterIntakeList from "@/components/nutrition/water/WaterIntakeList"

export const dynamic = "force-dynamic"

export default async function WaterPage() {
  const user = await requireAuth()
  const today = new Date()
  const startOfDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000)

  const [goal, totalToday, history, weeklyAvg, todayIntakes] = await Promise.all([
    getOrCreateWaterGoal(user.id),
    getDailyTotal(user.id, today),
    getDailyHistory(user.id, 7),
    getWeeklyAvg(user.id),
    prisma.waterIntake.findMany({
      where: { userId: user.id, date: { gte: startOfDay, lt: endOfDay } },
      orderBy: { createdAt: "desc" },
      select: { id: true, amountMl: true, source: true, createdAt: true },
    }),
  ])

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Hidratación</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Promedio semanal: <span className="font-mono tabular-nums">{weeklyAvg.toLocaleString("es-MX")} ml</span>
          </p>
        </div>
        <Link
          href="/dashboard/nutrition"
          className="text-sm text-sky-700 hover:underline dark:text-sky-300"
        >
          ← Nutrición
        </Link>
      </div>

      <WaterTrackerCard totalMl={totalToday} goalMl={goal.dailyGoalMl} />

      <WaterHistoryChart history={history} goalMl={goal.dailyGoalMl} />

      <div className="grid gap-6 md:grid-cols-2">
        <WaterIntakeList intakes={todayIntakes} />
        <WaterGoalForm
          dailyGoalMl={goal.dailyGoalMl}
          reminderIntervalHours={goal.reminderIntervalHours}
        />
      </div>
    </div>
  )
}
