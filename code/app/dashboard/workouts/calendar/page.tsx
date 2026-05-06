import { Suspense } from "react"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import WorkoutModeTabs from "@/components/workouts/WorkoutModeTabs"
import StreakCard from "@/components/workouts/calendar/StreakCard"
import WorkoutHeatmap from "@/components/workouts/calendar/WorkoutHeatmap"
import WorkoutCalendar from "@/components/workouts/calendar/WorkoutCalendar"
import { getDailyActivity } from "@/lib/workouts/streaks"

export default async function WorkoutCalendarPage() {
  const user = await requireAuth()

  const today = new Date()
  const yearAgo = new Date(today)
  yearAgo.setFullYear(today.getFullYear() - 1)

  const [streak, activity, workouts] = await Promise.all([
    prisma.workoutStreak.findUnique({ where: { userId: user.id } }),
    getDailyActivity(user.id, yearAgo, today),
    prisma.workout.findMany({
      where: {
        userId: user.id,
        deletedAt: null,
      },
      select: { id: true, name: true, type: true, date: true },
      orderBy: { date: "desc" },
    }),
  ])

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Calendario de Entrenamiento
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Rachas, heatmap anual y vista mensual de tu actividad
          </p>
        </div>

        <Suspense
          fallback={
            <div className="animate-pulse h-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />
          }
        >
          <WorkoutModeTabs />
        </Suspense>

        <div className="space-y-6">
          <StreakCard
            currentStreak={streak?.currentStreak ?? 0}
            longestStreak={streak?.longestStreak ?? 0}
            lastWorkoutDate={streak?.lastWorkoutDate ?? null}
          />

          <section className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
              Actividad del último año
            </h2>
            <WorkoutHeatmap activity={activity} daysBack={365} />
          </section>

          <section>
            <WorkoutCalendar
              workouts={workouts.map((w) => ({
                id: w.id,
                name: w.name,
                type: w.type,
                date: w.date,
              }))}
            />
          </section>
        </div>
      </div>
    </div>
  )
}
