"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { updateBodyProfile } from "@/app/dashboard/nutrition/body/actions"

export default function BodyProfileForm({
  heightCm,
  targetWeightKg,
}: {
  heightCm: number | null
  targetWeightKg: number | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [height, setHeight] = useState<string>(heightCm?.toString() ?? "")
  const [target, setTarget] = useState<string>(targetWeightKg?.toString() ?? "")
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    const heightNum = height ? parseFloat(height) : null
    const targetNum = target ? parseFloat(target) : null
    startTransition(async () => {
      const res = await updateBodyProfile({
        heightCm: heightNum,
        targetWeightKg: targetNum,
      })
      if (!res.success) {
        setFeedback({ ok: false, msg: res.error ?? "Error" })
        return
      }
      setFeedback({ ok: true, msg: "Guardado" })
      router.refresh()
    })
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
    >
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Perfil</h2>
      <p className="mt-1 text-xs text-gray-500">
        Necesario para calcular BMI y mostrar la línea de meta en el chart.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs text-gray-600 dark:text-gray-400">Altura (cm)</span>
          <input
            type="number"
            value={height}
            min={50}
            max={280}
            step="0.5"
            onChange={(e) => setHeight(e.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
        </label>
        <label className="block">
          <span className="text-xs text-gray-600 dark:text-gray-400">Peso meta (kg)</span>
          <input
            type="number"
            value={target}
            min={20}
            max={400}
            step="0.5"
            onChange={(e) => setTarget(e.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
      >
        Guardar perfil
      </button>
      {feedback && (
        <p className={`mt-2 text-xs ${feedback.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
          {feedback.msg}
        </p>
      )}
    </form>
  )
}
