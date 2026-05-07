"use client"

import { useTransition, useState } from "react"
import { useRouter } from "next/navigation"
import { removeBodyMeasurement } from "@/app/dashboard/nutrition/body/actions"

interface MeasurementRow {
  id: string
  date: Date
  weightKg: number | null
  bodyFatPercent: number | null
  waistCm: number | null
  hipCm: number | null
  chestCm: number | null
  armCm: number | null
  thighCm: number | null
  neckCm: number | null
  restingHeartRate: number | null
  notes: string | null
}

function formatDate(d: Date): string {
  return new Date(d).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatNum(n: number | null, unit: string): string | null {
  if (n === null || n === undefined) return null
  return `${n}${unit}`
}

export default function MeasurementsTimeline({
  measurements,
}: {
  measurements: MeasurementRow[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const remove = (id: string) => {
    if (!window.confirm("¿Eliminar esta medición?")) return
    setError(null)
    startTransition(async () => {
      const res = await removeBodyMeasurement(id)
      if (!res.success) {
        setError(res.error ?? "Error")
        return
      }
      router.refresh()
    })
  }

  if (measurements.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700">
        Sin mediciones aún.
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Historial</h2>
      {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
      <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-700">
        {measurements.map((m) => {
          const cells = [
            formatNum(m.weightKg, " kg"),
            formatNum(m.bodyFatPercent, "% grasa"),
            formatNum(m.waistCm, " cintura"),
            formatNum(m.chestCm, " pecho"),
            formatNum(m.armCm, " brazo"),
            formatNum(m.thighCm, " muslo"),
            formatNum(m.hipCm, " cadera"),
            formatNum(m.neckCm, " cuello"),
            m.restingHeartRate ? `${m.restingHeartRate} RHR` : null,
          ].filter(Boolean) as string[]
          return (
            <li key={m.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {formatDate(m.date)}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                    {cells.length > 0 ? cells.join(" · ") : "Sin valores"}
                  </p>
                  {m.notes && (
                    <p className="mt-1 text-xs italic text-gray-500">{m.notes}</p>
                  )}
                </div>
                <button
                  onClick={() => remove(m.id)}
                  disabled={pending}
                  className="shrink-0 text-xs text-rose-500 hover:underline disabled:opacity-60"
                >
                  Eliminar
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
