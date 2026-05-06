import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import Link from "next/link"
import { Suspense } from "react"
import WorkoutModeTabs from "@/components/workouts/WorkoutModeTabs"
import WorkoutList from "@/components/workouts/WorkoutList"
import GeneralOverview from "@/components/workouts/GeneralOverview"
import CardioWorkoutList from "@/components/workouts/cardio/CardioWorkoutList"
import WorkoutTemplatePanel from "@/components/workouts/templates/WorkoutTemplatePanel"
import StreakCard from "@/components/workouts/calendar/StreakCard"
import { WorkoutType } from "@prisma/client"
import FloatingActionButton from "@/components/ui/FloatingActionButton"

const modeToType: Record<string, WorkoutType> = {
  gym: "GYM",
  swimming: "SWIMMING",
  running: "RUNNING",
  cycling: "CYCLING",
}

const modeLabels: Record<string, string> = {
  general: "Entrenamiento",
  gym: "Gimnasio",
  swimming: "Natacion",
  running: "Correr",
  cycling: "Ciclismo",
}

export default async function WorkoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>
}) {
  const user = await requireAuth()
  const params = await searchParams
  const mode = params.mode || "general"

  if (mode === "general") {
    const [workouts, streak] = await Promise.all([
      prisma.workout.findMany({
        where: { userId: user.id },
        select: {
          id: true,
          name: true,
          type: true,
          date: true,
          duration: true,
          caloriesBurned: true,
        },
        orderBy: { date: "desc" },
      }),
      prisma.workoutStreak.findUnique({ where: { userId: user.id } }),
    ])

    return (
      <div className="p-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Entrenamiento</h1>
              <p className="text-gray-600 dark:text-gray-400 mt-2">Resumen de toda tu actividad</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard/workouts/record"
                className="px-4 py-2 bg-amber-500 text-gray-950 font-semibold rounded-lg shadow-sm hover:bg-amber-400 transition"
              >
                ▶︎ Empezar entrenamiento
              </Link>
              <Link
                href="/dashboard/workouts/calendar"
                className="px-4 py-2 border border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
              >
                Calendario
              </Link>
              <Link
                href="/dashboard/workouts/progress"
                className="px-4 py-2 border border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
              >
                Ver Progreso
              </Link>
            </div>
          </div>

          <Suspense fallback={<div className="animate-pulse h-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />}>
            <WorkoutModeTabs />
          </Suspense>

          <div className="mb-6">
            <StreakCard
              currentStreak={streak?.currentStreak ?? 0}
              longestStreak={streak?.longestStreak ?? 0}
              lastWorkoutDate={streak?.lastWorkoutDate ?? null}
            />
          </div>

          <GeneralOverview workouts={workouts} />
        </div>
      </div>
    )
  }

  if (mode === "gym") {
    const workouts = await prisma.workout.findMany({
      where: { userId: user.id, type: "GYM" },
      include: {
        exercises: {
          include: {
            exerciseType: true,
            muscleGroup: true,
            equipment: true,
          },
        },
      },
      orderBy: { date: "desc" },
    })

    return (
      <div className="p-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Gimnasio</h1>
              <p className="text-gray-600 dark:text-gray-400 mt-2">Tus sesiones de pesas y ejercicios</p>
            </div>
            <div className="flex gap-2">
              <WorkoutTemplatePanel workoutType="GYM" currentUserId={user.id} />
              <Link
                href="/dashboard/workouts/progress"
                className="px-4 py-2 border border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
              >
                Ver Progreso
              </Link>
            </div>
          </div>

          <Suspense fallback={<div className="animate-pulse h-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />}>
            <WorkoutModeTabs />
          </Suspense>

          <WorkoutList workouts={workouts} />

          <FloatingActionButton href="/dashboard/workouts/new?mode=gym" title="Nuevo Entrenamiento" />
        </div>
      </div>
    )
  }

  // Cardio modes: swimming, running, cycling
  const workoutType = modeToType[mode]
  if (!workoutType) {
    return (
      <div className="p-8">
        <div className="max-w-7xl mx-auto">
          <p className="text-gray-500">Modo no reconocido</p>
        </div>
      </div>
    )
  }

  const workouts = await prisma.workout.findMany({
    where: { userId: user.id, type: workoutType },
    include: { cardioSession: true },
    orderBy: { date: "desc" },
  })

  const cardioMode = mode as "swimming" | "running" | "cycling"

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{modeLabels[mode]}</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">Tus sesiones de {modeLabels[mode].toLowerCase()}</p>
          </div>
          <div className="flex gap-2">
            <WorkoutTemplatePanel workoutType={workoutType} currentUserId={user.id} />
            <Link
              href={`/dashboard/workouts/progress?mode=${mode}`}
              className="px-4 py-2 border border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20"
            >
              Ver Progreso
            </Link>
          </div>
        </div>

        <Suspense fallback={<div className="animate-pulse h-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />}>
          <WorkoutModeTabs />
        </Suspense>

        <CardioWorkoutList workouts={workouts} mode={cardioMode} />

        <FloatingActionButton href={`/dashboard/workouts/new?mode=${mode}`} title="Nueva Sesion" />
      </div>
    </div>
  )
}
