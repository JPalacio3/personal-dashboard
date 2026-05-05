import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import SplitsTable from "@/components/workouts/cardio/SplitsTable"
import HrZonesChart from "@/components/workouts/cardio/HrZonesChart"
import GpsRouteMap, { type GpsTracePoint } from "@/components/workouts/cardio/GpsRouteMap"
import { computeZones } from "@/lib/workouts/cardio/hr-zones"

const typeToMode: Record<string, string> = {
  SWIMMING: "swimming",
  RUNNING: "running",
  CYCLING: "cycling",
}

const modeLabels: Record<string, string> = {
  swimming: "Natación",
  running: "Carrera",
  cycling: "Ciclismo",
}

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireAuth()
  const { id } = await params

  const workout = await prisma.workout.findFirst({
    where: { id, userId: user.id },
    include: {
      cardioSession: {
        include: {
          splits: { orderBy: { splitNumber: "asc" } },
          heartRateZones: { orderBy: { zone: "asc" } },
        },
      },
    },
  })

  if (!workout) notFound()
  if (workout.type === "GYM") {
    redirect(`/dashboard/workouts/${id}/edit`)
  }

  const userProfile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { maxHeartRate: true, restingHeartRate: true },
  })

  const session = workout.cardioSession
  const mode = typeToMode[workout.type] ?? "running"
  const zones = computeZones(userProfile?.maxHeartRate, userProfile?.restingHeartRate)
  const trace = (session?.gpsTrace ?? null) as unknown as GpsTracePoint[] | null

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <Link
            href={`/dashboard/workouts?mode=${mode}`}
            className="text-blue-600 dark:text-blue-400 hover:underline text-sm"
          >
            ← Volver a {modeLabels[mode]}
          </Link>
          <div className="flex items-start justify-between mt-3">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                {workout.name}
              </h1>
              <p className="text-gray-600 dark:text-gray-400 mt-1">
                {new Date(workout.date).toLocaleDateString("es-MX", {
                  timeZone: "America/Mexico_City",
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                {workout.duration ? ` · ${workout.duration} min` : ""}
                {session?.distance ? ` · ${session.distance} ${session.distanceUnit}` : ""}
              </p>
            </div>
            <Link
              href={`/dashboard/workouts/${id}/edit`}
              className="text-sm px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700"
            >
              Editar
            </Link>
          </div>
        </div>

        {/* Headline metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {session?.avgHeartRate ? (
            <Metric label="FC Promedio" value={`${session.avgHeartRate} bpm`} />
          ) : null}
          {session?.maxHeartRate ? (
            <Metric label="FC Máxima" value={`${session.maxHeartRate} bpm`} />
          ) : null}
          {session?.elevationGain ? (
            <Metric label="Desnivel" value={`${session.elevationGain.toFixed(0)} m`} />
          ) : null}
          {session?.pace ? (
            <Metric label="Pace" value={`${session.pace.toFixed(2)} min/km`} />
          ) : null}
          {session?.avgSpeed ? (
            <Metric label="Vel. promedio" value={`${session.avgSpeed.toFixed(1)} km/h`} />
          ) : null}
          {workout.caloriesBurned ? (
            <Metric label="Calorías" value={`${workout.caloriesBurned.toFixed(0)} kcal`} />
          ) : null}
        </div>

        {/* Splits */}
        <section className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
            Splits
          </h2>
          <SplitsTable
            splits={(session?.splits ?? []).map((s) => ({
              splitNumber: s.splitNumber,
              distance: s.distance,
              duration: s.duration,
              pace: s.pace,
              avgHeartRate: s.avgHeartRate,
              elevationGain: s.elevationGain,
            }))}
            unit={(session?.distanceUnit as "km" | "m" | undefined) ?? "km"}
          />
        </section>

        {/* HR Zones */}
        <section className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Zonas de Frecuencia Cardíaca
            </h2>
            {!userProfile?.maxHeartRate && (
              <Link
                href="/dashboard/settings"
                className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
              >
                Configura tu FC máxima/reposo en Settings →
              </Link>
            )}
          </div>
          <HrZonesChart
            zones={zones}
            buckets={(session?.heartRateZones ?? []).map((z) => ({
              zone: z.zone,
              durationSeconds: z.durationSeconds,
              percentageInZone: z.percentageInZone,
            }))}
          />
        </section>

        {/* GPS Map */}
        {trace && Array.isArray(trace) && trace.length >= 2 && (
          <section className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <h2 className="text-lg font-semibold mb-3 text-gray-900 dark:text-white">
              Ruta GPS
            </h2>
            <GpsRouteMap trace={trace} />
          </section>
        )}

        {workout.notes && (
          <section className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-white">Notas</h2>
            <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
              {workout.notes}
            </p>
          </section>
        )}
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-lg font-semibold text-gray-900 dark:text-white">{value}</p>
    </div>
  )
}
