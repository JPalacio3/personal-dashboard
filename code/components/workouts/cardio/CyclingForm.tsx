"use client"

import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { createCardioWorkout, updateCardioWorkout } from "@/app/dashboard/workouts/actions"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import NativeNumberSelect from "@/components/ui/native-number-select"
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"
import CardioTemplateSelector, { type CardioTemplateData } from "@/components/workouts/templates/CardioTemplateSelector"
import SplitsForm, { type SplitFormRow } from "@/components/workouts/cardio/SplitsForm"

const cyclingFormSchema = z.object({
  name: z.string().min(3, "Minimo 3 caracteres").max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha invalida"),
  duration: z.number().int().min(1, "Minimo 1 minuto").optional(),
  caloriesBurned: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
  distance: z.number().min(0).optional(),
  avgSpeed: z.number().min(0).optional(),
  maxSpeed: z.number().min(0).optional(),
  elevationGain: z.number().min(0).optional(),
  avgHeartRate: z.number().int().min(30).max(250).optional(),
  maxHeartRate: z.number().int().min(30).max(250).optional(),
})

type CyclingFormData = z.infer<typeof cyclingFormSchema>

interface CyclingFormProps {
  workout?: {
    id: string
    name: string
    date: Date
    duration?: number | null
    caloriesBurned?: number | null
    notes?: string | null
    cardioSession?: {
      distance?: number | null
      avgSpeed?: number | null
      maxSpeed?: number | null
      elevationGain?: number | null
      avgHeartRate?: number | null
      maxHeartRate?: number | null
      splits?: Array<{
        splitNumber: number
        distance: number
        duration: number
        avgHeartRate?: number | null
      }> | null
    } | null
  }
}

export default function CyclingForm({ workout }: CyclingFormProps) {
  const router = useRouter()
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const isEditing = !!workout

  const form = useForm<CyclingFormData>({
    resolver: zodResolver(cyclingFormSchema),
    defaultValues: {
      name: workout?.name || "",
      date: workout?.date
        ? new Date(workout.date).toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" })
        : new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" }),
      duration: workout?.duration || undefined,
      caloriesBurned: workout?.caloriesBurned || undefined,
      notes: workout?.notes || "",
      distance: workout?.cardioSession?.distance || undefined,
      avgSpeed: workout?.cardioSession?.avgSpeed || undefined,
      maxSpeed: workout?.cardioSession?.maxSpeed || undefined,
      elevationGain: workout?.cardioSession?.elevationGain || undefined,
      avgHeartRate: workout?.cardioSession?.avgHeartRate || undefined,
      maxHeartRate: workout?.cardioSession?.maxHeartRate || undefined,
    },
  })

  const initialSplitRows: SplitFormRow[] = (workout?.cardioSession?.splits ?? []).map((s) => ({
    splitNumber: s.splitNumber,
    distance: s.distance,
    duration: s.duration,
    avgHeartRate: s.avgHeartRate ?? "",
  }))
  const [splits, setSplits] = useState<SplitFormRow[]>(initialSplitRows)
  const handleSplitsChange = useCallback((rows: SplitFormRow[]) => setSplits(rows), [])

  // Subscribe via useWatch (compiler-safe alternative to form.watch).
  const watched = useWatch({ control: form.control })

  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(form.formState.isDirty)

  const onSubmit = async (data: CyclingFormData) => {
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("name", data.name)
      formData.append("type", "CYCLING")
      formData.append("date", data.date)
      if (data.duration) formData.append("duration", data.duration.toString())
      if (data.caloriesBurned) formData.append("caloriesBurned", data.caloriesBurned.toString())
      if (data.notes) formData.append("notes", data.notes)
      const splitsPayload = splits
        .filter((s) => s.distance !== "" && s.duration !== "")
        .map((s) => ({
          splitNumber: s.splitNumber,
          distance: Number(s.distance),
          duration: Number(s.duration),
          avgHeartRate: s.avgHeartRate === "" ? null : Number(s.avgHeartRate),
        }))

      formData.append("session", JSON.stringify({
        distance: data.distance || null,
        distanceUnit: "km",
        avgSpeed: data.avgSpeed || null,
        maxSpeed: data.maxSpeed || null,
        elevationGain: data.elevationGain || null,
        avgHeartRate: data.avgHeartRate || null,
        maxHeartRate: data.maxHeartRate || null,
        splits: splitsPayload,
      }))

      const result = isEditing
        ? await updateCardioWorkout(workout.id, formData)
        : await createCardioWorkout(formData)

      if (result.success) {
        router.push("/dashboard/workouts?mode=cycling")
        router.refresh()
      } else {
        setError(result.error || "Error al guardar")
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al guardar la sesion")
    } finally {
      setLoading(false)
    }
  }

  const handleTemplateLoad = (data: CardioTemplateData) => {
    if (data.name) form.setValue("name", data.name)
    if (data.duration) form.setValue("duration", data.duration)
    if (data.distance) form.setValue("distance", data.distance)
    if (data.caloriesBurned) form.setValue("caloriesBurned", data.caloriesBurned)
    if (data.avgHeartRate) form.setValue("avgHeartRate", data.avgHeartRate)
    if (data.avgSpeed) form.setValue("avgSpeed", data.avgSpeed)
    if (data.maxSpeed) form.setValue("maxSpeed", data.maxSpeed)
    if (data.elevationGain) form.setValue("elevationGain", data.elevationGain)
  }

  return (
    <form ref={formRef} onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      {!isEditing && (
        <CardioTemplateSelector
          workoutType="CYCLING"
          onTemplateLoad={handleTemplateLoad}
        />
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Detalles de la Sesion</h3>

        <div>
          <Label>Nombre * <HelpTooltip text="Nombre descriptivo de tu ruta. Ej: 'Ruta dominical', 'MTB cerro', 'Rodada nocturna'." /></Label>
          <Input
            type="text"
            {...form.register("name")}
            className="mt-1"
            placeholder="ej., Ruta dominical, MTB cerro"
          />
          {form.formState.errors.name && (
            <p className="mt-1 text-sm text-red-600">{form.formState.errors.name.message}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Fecha * <HelpTooltip text="Fecha en que realizaste la ruta en bicicleta." /></Label>
            <Input
              type="date"
              {...form.register("date")}
              className="mt-1"
            />
          </div>
          <div>
            <Label>Duracion (min) <HelpTooltip text="Tiempo total de rodada en minutos. Rango recomendado: 30-180 min." /></Label>
            <NativeNumberSelect
              value={watched.duration ?? ""}
              onValueChange={(v) => form.setValue("duration", Number(v), { shouldDirty: true })}
              min={5}
              max={240}
              step={5}
              placeholder="min"
              className="mt-1"
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Metricas de Ciclismo</h3>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Distancia (km) <HelpTooltip text="Distancia total recorrida en kilometros. Rango tipico: 15-100 km por rodada." /></Label>
            <Input
              type="number"
              {...form.register("distance", { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? undefined : Number(v) })}
              min="0"
              step="0.1"
              className="mt-1"
              placeholder="30.0"
            />
          </div>
          <div>
            <Label>Vel. Promedio (km/h) <HelpTooltip text="Velocidad promedio en km/h. Rango tipico: 20-35 km/h en ruta, 10-20 km/h en MTB." /></Label>
            <Input
              type="number"
              {...form.register("avgSpeed", { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? undefined : Number(v) })}
              min="0"
              step="0.1"
              className="mt-1"
              placeholder="25.0"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Vel. Maxima (km/h) <HelpTooltip text="Velocidad maxima alcanzada durante la rodada. Util para medir picos de rendimiento." /></Label>
            <Input
              type="number"
              {...form.register("maxSpeed", { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? undefined : Number(v) })}
              min="0"
              step="0.1"
              className="mt-1"
              placeholder="45.0"
            />
          </div>
          <div>
            <Label>Desnivel (m) <HelpTooltip text="Metros de elevacion total ganados. Rutas planas: 0-100 m, montaña: 500-2000+ m." /></Label>
            <NativeNumberSelect
              value={watched.elevationGain ?? ""}
              onValueChange={(v) => form.setValue("elevationGain", Number(v), { shouldDirty: true })}
              min={0}
              max={2000}
              step={25}
              placeholder="m"
              className="mt-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>FC Promedio (bpm) <HelpTooltip text="Frecuencia cardiaca promedio. Rango tipico: 120-170 bpm dependiendo de la intensidad." /></Label>
            <NativeNumberSelect
              value={watched.avgHeartRate ?? ""}
              onValueChange={(v) => form.setValue("avgHeartRate", Number(v), { shouldDirty: true })}
              min={60}
              max={220}
              step={5}
              placeholder="bpm"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Calorias (kcal) <HelpTooltip text="Estimacion de calorias quemadas. Rango tipico: 300-1000 kcal por hora en ciclismo." /></Label>
            <NativeNumberSelect
              value={watched.caloriesBurned ?? ""}
              onValueChange={(v) => form.setValue("caloriesBurned", Number(v), { shouldDirty: true })}
              min={50}
              max={2000}
              step={25}
              placeholder="kcal"
              className="mt-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>FC Máxima (bpm) <HelpTooltip text="Frecuencia cardiaca pico durante la rodada. Útil para validar zonas Z5." /></Label>
            <NativeNumberSelect
              value={watched.maxHeartRate ?? ""}
              onValueChange={(v) => form.setValue("maxHeartRate", Number(v), { shouldDirty: true })}
              min={60}
              max={250}
              step={5}
              placeholder="bpm"
              className="mt-1"
            />
          </div>
          <div />
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <SplitsForm
          unit="km"
          initialSplits={initialSplitRows}
          onChange={handleSplitsChange}
        />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <Label>Notas <HelpTooltip text="Observaciones sobre la rodada: terreno, mecanica, clima, como te sentiste." /></Label>
        <Textarea
          {...form.register("notes")}
          rows={2}
          maxLength={500}
          className="mt-1"
          placeholder="Como estuvo la ruta?"
        />
      </div>

      <div className="flex justify-end space-x-3">
        <Button type="button" variant="outline" onClick={() => requestNavigation(() => router.back())}>
          Cancelar
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? "Guardando..." : isEditing ? "Actualizar" : "Crear Sesion"}
        </Button>
      </div>

      <UnsavedChangesDialog
        open={showDialog}
        onConfirm={confirmNavigation}
        onCancel={cancelNavigation}
      />
    </form>
  )
}
