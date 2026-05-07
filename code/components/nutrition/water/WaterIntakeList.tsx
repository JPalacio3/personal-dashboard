"use client"

import { useTransition, useState } from "react"
import { useRouter } from "next/navigation"
import { removeWaterIntake } from "@/app/dashboard/nutrition/water/actions"

interface IntakeRow {
  id: string
  amountMl: number
  source: string | null
  createdAt: Date
}

function formatTime(d: Date): string {
  return new Date(d).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })
}

export default function WaterIntakeList({ intakes }: { intakes: IntakeRow[] }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const remove = (id: string) => {
    setError(null)
    startTransition(async () => {
      const res = await removeWaterIntake(id)
      if (!res.success) {
        setError(res.error ?? "Error eliminando")
        return
      }
      router.refresh()
    })
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        Registros de hoy
      </h2>
      {intakes.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
          Aún no has registrado nada hoy.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-700">
          {intakes.map((it) => (
            <li key={it.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <span className="font-mono tabular-nums text-gray-900 dark:text-gray-100">
                  {it.amountMl} ml
                </span>{" "}
                <span className="text-xs text-gray-500">{formatTime(it.createdAt)}</span>
              </div>
              <button
                onClick={() => remove(it.id)}
                disabled={pending}
                className="text-xs text-rose-500 hover:underline disabled:opacity-60"
              >
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
    </div>
  )
}
