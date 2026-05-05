"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { HeartIcon } from "@heroicons/react/24/outline"
import { updateCardioProfile } from "@/app/dashboard/settings/actions"
import { computeZones } from "@/lib/workouts/cardio/hr-zones"

interface CardioProfileFormProps {
  maxHeartRate: number | null
  restingHeartRate: number | null
}

export default function CardioProfileForm({
  maxHeartRate,
  restingHeartRate,
}: CardioProfileFormProps) {
  const [maxHr, setMaxHr] = useState<string>(maxHeartRate?.toString() ?? "")
  const [restHr, setRestHr] = useState<string>(restingHeartRate?.toString() ?? "")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string>("")

  const zones = computeZones(
    maxHr ? parseInt(maxHr, 10) : null,
    restHr ? parseInt(restHr, 10) : null
  )

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setMessage("")
    const fd = new FormData()
    if (maxHr) fd.append("maxHeartRate", maxHr)
    if (restHr) fd.append("restingHeartRate", restHr)
    const result = await updateCardioProfile(fd)
    setSaving(false)
    setMessage(result.success ? "Guardado" : result.error || "Error")
  }

  return (
    <form
      onSubmit={onSubmit}
      className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-4"
    >
      <div className="flex items-center gap-2">
        <HeartIcon className="h-5 w-5 text-red-500" />
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          Perfil cardio (zonas FC)
        </h2>
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Usados para calcular zonas Z1–Z5 (Karvonen). Si los dejas vacíos, el
        cálculo usa valores por defecto (max=190, reposo=60).
      </p>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>FC Máxima (bpm)</Label>
          <Input
            type="number"
            min="60"
            max="250"
            value={maxHr}
            onChange={(e) => setMaxHr(e.target.value)}
            placeholder="ej. 185"
            className="mt-1"
          />
        </div>
        <div>
          <Label>FC Reposo (bpm)</Label>
          <Input
            type="number"
            min="30"
            max="120"
            value={restHr}
            onChange={(e) => setRestHr(e.target.value)}
            placeholder="ej. 55"
            className="mt-1"
          />
        </div>
      </div>

      {/* Live preview of zones */}
      <div className="grid grid-cols-5 gap-2 pt-2">
        {zones.map((z) => (
          <div
            key={z.zone}
            className="text-center p-2 rounded-md bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
          >
            <p className="text-xs font-medium text-gray-600 dark:text-gray-300">
              Z{z.zone}
            </p>
            <p className="text-xs font-mono text-gray-900 dark:text-white">
              {z.minBpm}-{z.maxBpm}
            </p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
        {message && (
          <p
            className={`text-sm ${
              message === "Guardado"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {message}
          </p>
        )}
      </div>
    </form>
  )
}
