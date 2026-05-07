"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { updateGoal } from "@/app/dashboard/nutrition/water/actions"

export default function WaterGoalForm({
  dailyGoalMl,
  reminderIntervalHours,
}: {
  dailyGoalMl: number
  reminderIntervalHours: number
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [goal, setGoal] = useState(dailyGoalMl)
  const [interval, setInterval] = useState(reminderIntervalHours)
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    startTransition(async () => {
      const res = await updateGoal({
        dailyGoalMl: goal,
        reminderIntervalHours: interval,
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
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Meta diaria</h2>
      <div className="mt-3 space-y-3">
        <label className="block">
          <span className="text-xs text-gray-600 dark:text-gray-400">Mililitros / día</span>
          <input
            type="number"
            value={goal}
            min={250}
            max={10000}
            step={50}
            onChange={(e) => setGoal(Math.max(250, Math.min(10000, parseInt(e.target.value) || 250)))}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-sky-400 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
        </label>
        <label className="block">
          <span className="text-xs text-gray-600 dark:text-gray-400">Recordatorio cada (horas)</span>
          <input
            type="number"
            value={interval}
            min={1}
            max={12}
            onChange={(e) => setInterval(Math.max(1, Math.min(12, parseInt(e.target.value) || 3)))}
            className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-sky-400 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
          <span className="mt-1 block text-[11px] text-gray-500">
            (Los reminders se activan cuando el cron de B2 esté listo.)
          </span>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="mt-3 w-full rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
      >
        Guardar meta
      </button>
      {feedback && (
        <p className={`mt-2 text-xs ${feedback.ok ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
          {feedback.msg}
        </p>
      )}
    </form>
  )
}
