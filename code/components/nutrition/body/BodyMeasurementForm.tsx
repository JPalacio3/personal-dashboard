"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createBodyMeasurement } from "@/app/dashboard/nutrition/body/actions"

interface BodyMeasurementFormProps {
  /** Last measurement values used to pre-fill the form. */
  defaults?: {
    weightKg?: number | null
    bodyFatPercent?: number | null
    waistCm?: number | null
    hipCm?: number | null
    chestCm?: number | null
    armCm?: number | null
    thighCm?: number | null
    neckCm?: number | null
    restingHeartRate?: number | null
  }
}

function todayISO(): string {
  const d = new Date()
  const pad = (n: number) => n.toString().padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function numField(value: string): number | null {
  if (value === "" || value === undefined) return null
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : null
}

export default function BodyMeasurementForm({ defaults }: BodyMeasurementFormProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const [date, setDate] = useState(todayISO())
  const [weight, setWeight] = useState(defaults?.weightKg?.toString() ?? "")
  const [bodyFat, setBodyFat] = useState(defaults?.bodyFatPercent?.toString() ?? "")
  const [waist, setWaist] = useState(defaults?.waistCm?.toString() ?? "")
  const [hip, setHip] = useState(defaults?.hipCm?.toString() ?? "")
  const [chest, setChest] = useState(defaults?.chestCm?.toString() ?? "")
  const [arm, setArm] = useState(defaults?.armCm?.toString() ?? "")
  const [thigh, setThigh] = useState(defaults?.thighCm?.toString() ?? "")
  const [neck, setNeck] = useState(defaults?.neckCm?.toString() ?? "")
  const [rhr, setRhr] = useState(defaults?.restingHeartRate?.toString() ?? "")
  const [notes, setNotes] = useState("")

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const res = await createBodyMeasurement({
        date,
        weightKg: numField(weight),
        bodyFatPercent: numField(bodyFat),
        waistCm: numField(waist),
        hipCm: numField(hip),
        chestCm: numField(chest),
        armCm: numField(arm),
        thighCm: numField(thigh),
        neckCm: numField(neck),
        restingHeartRate: numField(rhr) === null ? null : Math.round(numField(rhr)!),
        notes: notes || null,
      })
      if (!res.success) {
        setError(res.error ?? "Error")
        return
      }
      setWeight("")
      setBodyFat("")
      setNotes("")
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm font-medium text-emerald-700 hover:border-emerald-400 dark:border-gray-600 dark:bg-gray-800 dark:text-emerald-400"
      >
        + Nueva medición
      </button>
    )
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Nueva medición</h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-gray-500 hover:underline"
        >
          Cancelar
        </button>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Fecha" type="date" value={date} onChange={setDate} required />
        <Field label="Peso (kg)" value={weight} onChange={setWeight} step="0.1" />
        <Field label="Body fat (%)" value={bodyFat} onChange={setBodyFat} step="0.1" />
        <Field label="Cintura (cm)" value={waist} onChange={setWaist} step="0.5" />
        <Field label="Cadera (cm)" value={hip} onChange={setHip} step="0.5" />
        <Field label="Pecho (cm)" value={chest} onChange={setChest} step="0.5" />
        <Field label="Brazo (cm)" value={arm} onChange={setArm} step="0.5" />
        <Field label="Muslo (cm)" value={thigh} onChange={setThigh} step="0.5" />
        <Field label="Cuello (cm)" value={neck} onChange={setNeck} step="0.5" />
        <Field label="RHR (bpm)" value={rhr} onChange={setRhr} step="1" />
      </div>
      <label className="mt-3 block">
        <span className="text-xs text-gray-600 dark:text-gray-400">Notas</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
        />
      </label>
      {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
      >
        Guardar
      </button>
    </form>
  )
}

function Field({
  label,
  value,
  onChange,
  type = "number",
  step,
  required,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  step?: string
  required?: boolean
}) {
  return (
    <label className="block">
      <span className="text-xs text-gray-600 dark:text-gray-400">{label}</span>
      <input
        type={type}
        value={value}
        step={step}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
      />
    </label>
  )
}
