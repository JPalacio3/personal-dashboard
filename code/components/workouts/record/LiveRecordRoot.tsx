"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import RecordHeader from "./RecordHeader"
import RestTimer from "./RestTimer"
import SetCounter from "./SetCounter"
import {
  finishLiveWorkout,
  logLiveWorkoutStarted,
  type FinishLiveInput,
} from "@/app/dashboard/workouts/record/actions"
import { useAchievementToast } from "@/components/achievements/AchievementToastProvider"

interface ExerciseOption {
  id: string
  name: string
}

interface RecordedSet {
  reps: number
  weight: number | null
  loggedAt: number
}

interface RecordedExercise {
  exerciseTypeId: string
  name: string
  sets: RecordedSet[]
}

const DEFAULT_REST_SECONDS = 90

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}m ${s}s`
}

export default function LiveRecordRoot({
  exercises,
}: {
  exercises: ExerciseOption[]
}) {
  const router = useRouter()
  const { notify } = useAchievementToast()

  const [phase, setPhase] = useState<"setup" | "recording">("setup")
  const [workoutName, setWorkoutName] = useState("Entrenamiento")
  const [startedAt, setStartedAt] = useState<number>(0)
  const [audioEnabled, setAudioEnabled] = useState(true)

  const [recorded, setRecorded] = useState<RecordedExercise[]>([])
  const [currentExerciseId, setCurrentExerciseId] = useState<string>(exercises[0]?.id ?? "")

  const [currentWeight, setCurrentWeight] = useState<number>(20)
  const [currentReps, setCurrentReps] = useState<number>(10)
  // restEpoch is the epoch ms at which the current rest started, or null when
  // no rest is active. Used as React `key` to remount RestTimer on each rest.
  const [restEpoch, setRestEpoch] = useState<number | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentExerciseName = useMemo(() => {
    return exercises.find((e) => e.id === currentExerciseId)?.name ?? ""
  }, [exercises, currentExerciseId])

  const currentExerciseRecord = useMemo(() => {
    return recorded.find((r) => r.exerciseTypeId === currentExerciseId) ?? null
  }, [recorded, currentExerciseId])

  const startWorkout = useCallback(async () => {
    if (!currentExerciseId) {
      setError("Selecciona un ejercicio antes de empezar")
      return
    }
    setError(null)
    setStartedAt(Date.now())
    setPhase("recording")
    void logLiveWorkoutStarted()
  }, [currentExerciseId])

  const addSet = useCallback(() => {
    if (!currentExerciseId) return
    if (currentReps < 1) {
      setError("Las reps deben ser al menos 1")
      return
    }
    setError(null)

    const newSet: RecordedSet = {
      reps: currentReps,
      weight: currentWeight > 0 ? currentWeight : null,
      loggedAt: Date.now(),
    }

    setRecorded((prev) => {
      const idx = prev.findIndex((r) => r.exerciseTypeId === currentExerciseId)
      if (idx === -1) {
        return [
          ...prev,
          {
            exerciseTypeId: currentExerciseId,
            name: currentExerciseName,
            sets: [newSet],
          },
        ]
      }
      const next = [...prev]
      next[idx] = { ...next[idx], sets: [...next[idx].sets, newSet] }
      return next
    })

    setRestEpoch(Date.now())
  }, [currentExerciseId, currentExerciseName, currentReps, currentWeight])

  const removeLastSet = useCallback(() => {
    setRecorded((prev) => {
      const idx = prev.findIndex((r) => r.exerciseTypeId === currentExerciseId)
      if (idx === -1) return prev
      const trimmed = [...prev[idx].sets]
      trimmed.pop()
      const next = [...prev]
      if (trimmed.length === 0) {
        next.splice(idx, 1)
      } else {
        next[idx] = { ...next[idx], sets: trimmed }
      }
      return next
    })
  }, [currentExerciseId])

  const handleFinish = useCallback(async () => {
    if (recorded.length === 0) {
      setError("Registra al menos un set antes de finalizar")
      return
    }
    setFinishing(true)
    setError(null)

    const payload: FinishLiveInput = {
      name: workoutName.trim() || "Entrenamiento",
      startedAtMs: startedAt,
      durationSeconds: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
      weightUnit: "kg",
      exercises: recorded.map((ex) => ({
        exerciseTypeId: ex.exerciseTypeId,
        sets: ex.sets.map((s) => ({ reps: s.reps, weight: s.weight ?? null })),
      })),
    }

    const result = await finishLiveWorkout(payload)
    if (!result.success) {
      setError(result.error ?? "No se pudo guardar")
      setFinishing(false)
      return
    }

    if (result.unlockedAchievements && result.unlockedAchievements.length > 0) {
      notify(result.unlockedAchievements)
    }

    router.push("/dashboard/workouts")
  }, [notify, recorded, router, startedAt, workoutName])

  const handleCancel = useCallback(() => {
    if (recorded.length > 0) {
      const ok = window.confirm("Vas a salir y se perderá el progreso. ¿Estás seguro?")
      if (!ok) return
    }
    router.push("/dashboard/workouts")
  }, [recorded.length, router])

  // Block accidental tab close while recording.
  useEffect(() => {
    if (phase !== "recording") return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [phase])

  if (phase === "setup") {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-6 text-white">
        <h1 className="text-2xl font-bold">Empezar entrenamiento</h1>

        <label className="block">
          <span className="text-xs uppercase tracking-wider text-gray-400">Nombre</span>
          <input
            value={workoutName}
            onChange={(e) => setWorkoutName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white placeholder:text-gray-500 focus:border-amber-400 focus:outline-none"
            placeholder="Push day"
          />
        </label>

        <label className="block">
          <span className="text-xs uppercase tracking-wider text-gray-400">
            Primer ejercicio
          </span>
          <select
            value={currentExerciseId}
            onChange={(e) => setCurrentExerciseId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="">Selecciona…</option>
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
          {exercises.length === 0 && (
            <span className="mt-1 block text-xs text-amber-300">
              No tienes ejercicios catalogados todavía. Crea uno desde el formulario normal primero.
            </span>
          )}
        </label>

        {error && (
          <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>
        )}

        <div className="mt-auto flex flex-col gap-2">
          <button
            onClick={startWorkout}
            disabled={!currentExerciseId}
            className="rounded-2xl bg-amber-500 py-4 text-lg font-bold text-gray-950 shadow-lg shadow-amber-900/40 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ▶︎ Empezar
          </button>
          <button
            onClick={() => router.push("/dashboard/workouts")}
            className="rounded-2xl border border-white/10 py-3 text-sm text-gray-300 hover:bg-white/5"
          >
            Cancelar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gray-950 text-white">
      <RecordHeader
        workoutName={workoutName}
        startedAt={startedAt}
        audioEnabled={audioEnabled}
        onToggleAudio={() => setAudioEnabled((v) => !v)}
        onFinish={handleFinish}
        onCancel={handleCancel}
        finishing={finishing}
      />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        <div>
          <label className="text-xs uppercase tracking-wider text-gray-400">Ejercicio</label>
          <select
            value={currentExerciseId}
            onChange={(e) => setCurrentExerciseId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white focus:border-amber-400 focus:outline-none"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-between gap-3">
          <SetCounter
            label="Peso"
            value={currentWeight}
            step={2.5}
            min={0}
            max={500}
            unit="kg"
            onChange={setCurrentWeight}
          />
          <SetCounter
            label="Reps"
            value={currentReps}
            step={1}
            min={1}
            max={50}
            onChange={setCurrentReps}
          />
        </div>

        <button
          onClick={addSet}
          className="rounded-2xl bg-emerald-500 py-5 text-xl font-bold text-gray-950 shadow-lg shadow-emerald-900/30 transition active:scale-[0.98] active:bg-emerald-400"
        >
          + Set
        </button>

        {restEpoch !== null && (
          <RestTimer
            key={restEpoch}
            durationSeconds={DEFAULT_REST_SECONDS}
            audioEnabled={audioEnabled}
            onComplete={() => setRestEpoch(null)}
            onSkip={() => setRestEpoch(null)}
          />
        )}

        {currentExerciseRecord && currentExerciseRecord.sets.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-gray-400">
              <span>Sets de {currentExerciseRecord.name}</span>
              <button onClick={removeLastSet} className="text-rose-300 hover:underline">
                Deshacer último
              </button>
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {currentExerciseRecord.sets.map((s, idx) => (
                <li key={s.loggedAt} className="flex items-center justify-between font-mono tabular-nums">
                  <span className="text-gray-400">#{idx + 1}</span>
                  <span>
                    {s.weight ? `${s.weight}kg × ${s.reps}` : `${s.reps} reps`}
                  </span>
                  <span className="text-gray-500 text-xs">
                    {formatElapsed(Math.floor((s.loggedAt - startedAt) / 1000))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {recorded.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs text-gray-400">
            <p className="font-medium uppercase tracking-wider">Resumen</p>
            <ul className="mt-1 space-y-0.5">
              {recorded.map((ex) => (
                <li key={ex.exerciseTypeId} className="flex justify-between">
                  <span className="truncate pr-2">{ex.name}</span>
                  <span className="font-mono tabular-nums">{ex.sets.length} sets</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {error && (
          <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>
        )}
      </main>
    </div>
  )
}
