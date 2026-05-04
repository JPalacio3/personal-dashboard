"use client"

import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { createCardioWorkout, updateCardioWorkout } from "@/app/dashboard/workouts/actions"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import NativeNumberSelect from "@/components/ui/native-number-select"
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"
import CardioTemplateSelector, { type CardioTemplateData } from "@/components/workouts/templates/CardioTemplateSelector"

const swimmingFormSchema = z.object({
  name: z.string().min(3, "Minimo 3 caracteres").max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha invalida"),
  duration: z.number().int().min(1, "Minimo 1 minuto").optional(),
  caloriesBurned: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
  distance: z.number().min(0).optional(),
  laps: z.number().int().min(1).optional(),
  poolSize: z.enum(["25", "50"]).optional(),
  strokeType: z.enum(["FREESTYLE", "BACKSTROKE", "BREASTSTROKE", "BUTTERFLY", "MIXED"]).optional(),
  avgHeartRate: z.number().int().min(30).max(250).optional(),
})

type SwimmingFormData = z.infer<typeof swimmingFormSchema>

interface SwimmingFormProps {
  workout?: {
    id: string
    name: string
    date: Date
    duration?: number | null
    caloriesBurned?: number | null
    notes?: string | null
    cardioSession?: {
      distance?: number | null
      laps?: number | null
      poolSize?: number | null
      strokeType?: string | null
      avgHeartRate?: number | null
    } | null
  }
}

const strokeLabels: Record<string, string> = {
  FREESTYLE: "Libre",
  BACKSTROKE: "Dorso",
  BREASTSTROKE: "Pecho",
  BUTTERFLY: "Mariposa",
  MIXED: "Mixto",
}

export default function SwimmingForm({ workout }: SwimmingFormProps) {
  const router = useRouter()
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const isEditing = !!workout

  const form = useForm<SwimmingFormData>({
    resolver: zodResolver(swimmingFormSchema),
    defaultValues: {
      name: workout?.name || "",
      date: workout?.date
        ? new Date(workout.date).toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" })
        : new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" }),
      duration: workout?.duration || undefined,
      caloriesBurned: workout?.caloriesBurned || undefined,
      notes: workout?.notes || "",
      distance: workout?.cardioSession?.distance || undefined,
      laps: workout?.cardioSession?.laps || undefined,
      poolSize: workout?.cardioSession?.poolSize?.toString() as "25" | "50" | undefined,
      strokeType: (workout?.cardioSession?.strokeType as SwimmingFormData["strokeType"]) || undefined,
      avgHeartRate: workout?.cardioSession?.avgHeartRate || undefined,
    },
  })

  // Subscribe via useWatch (compiler-safe alternative to form.watch).
  const watched = useWatch({ control: form.control })

  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(form.formState.isDirty)

  const onSubmit = async (data: SwimmingFormData) => {
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("name", data.name)
      formData.append("type", "SWIMMING")
      formData.append("date", data.date)
      if (data.duration) formData.append("duration", data.duration.toString())
      if (data.caloriesBurned) formData.append("caloriesBurned", data.caloriesBurned.toString())
      if (data.notes) formData.append("notes", data.notes)
      formData.append("session", JSON.stringify({
        distance: data.distance || null,
        distanceUnit: "m",
        laps: data.laps || null,
        poolSize: data.poolSize || null,
        strokeType: data.strokeType || null,
        avgHeartRate: data.avgHeartRate || null,
      }))

      const result = isEditing
        ? await updateCardioWorkout(workout.id, formData)
        : await createCardioWorkout(formData)

      if (result.success) {
        router.push("/dashboard/workouts?mode=swimming")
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
    if (data.laps) form.setValue("laps", data.laps)
    if (data.poolSize) form.setValue("poolSize", data.poolSize as "25" | "50")
    if (data.strokeType) form.setValue("strokeType", data.strokeType as SwimmingFormData["strokeType"])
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
          workoutType="SWIMMING"
          onTemplateLoad={handleTemplateLoad}
        />
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Detalles de la Sesion</h3>

        <div>
          <Label>Nombre * <HelpTooltip text="Nombre descriptivo de tu sesion de natacion. Ej: 'Natacion mañana', 'Entrenamiento intervalos'." /></Label>
          <Input
            type="text"
            {...form.register("name")}
            className="mt-1"
            placeholder="ej., Natacion mañana, Entrenamiento piscina"
          />
          {form.formState.errors.name && (
            <p className="mt-1 text-sm text-red-600">{form.formState.errors.name.message}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Fecha * <HelpTooltip text="Fecha en que realizaste la sesion de natacion." /></Label>
            <Input
              type="date"
              {...form.register("date")}
              className="mt-1"
            />
          </div>
          <div>
            <Label>Duracion (min) <HelpTooltip text="Tiempo total en la alberca en minutos. Rango recomendado: 30-60 min." /></Label>
            <NativeNumberSelect
              value={watched.duration ?? ""}
              onValueChange={(v) => form.setValue("duration", Number(v), { shouldDirty: true })}
              min={5}
              max={120}
              step={5}
              placeholder="min"
              className="mt-1"
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Metricas de Natacion</h3>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Distancia (m) <HelpTooltip text="Distancia total nadada en metros. Rango tipico: 500-3000 m por sesion." /></Label>
            <NativeNumberSelect
              value={watched.distance ?? ""}
              onValueChange={(v) => form.setValue("distance", Number(v), { shouldDirty: true })}
              min={50}
              max={5000}
              step={50}
              placeholder="m"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Vueltas <HelpTooltip text="Numero de largos completados. Se calcula automaticamente si sabes la distancia y el tamaño de la alberca." /></Label>
            <NativeNumberSelect
              value={watched.laps ?? ""}
              onValueChange={(v) => form.setValue("laps", Number(v), { shouldDirty: true })}
              min={1}
              max={100}
              placeholder="largos"
              className="mt-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Alberca <HelpTooltip text="Tamaño de la alberca: 25 m (olimpica corta) o 50 m (olimpica). Ayuda a calcular distancia por vuelta." /></Label>
            <Select
              value={watched.poolSize || ""}
              onValueChange={(val) => form.setValue("poolSize", val as "25" | "50", { shouldValidate: true })}
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Seleccionar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 metros</SelectItem>
                <SelectItem value="50">50 metros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Estilo <HelpTooltip text="Estilo predominante de nado: Libre, Dorso, Pecho, Mariposa o Mixto." /></Label>
            <Select
              value={watched.strokeType || ""}
              onValueChange={(val) => form.setValue("strokeType", val as SwimmingFormData["strokeType"], { shouldValidate: true })}
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Seleccionar" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(strokeLabels).map(([key, label]) => (
                  <SelectItem key={key} value={key}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>FC Promedio (bpm) <HelpTooltip text="Frecuencia cardiaca promedio durante la sesion. Rango tipico: 120-170 bpm dependiendo de la intensidad." /></Label>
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
            <Label>Calorias (kcal) <HelpTooltip text="Estimacion de calorias quemadas. Rango tipico en natacion: 300-700 kcal por hora." /></Label>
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
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <Label>Notas <HelpTooltip text="Observaciones sobre la sesion: condiciones de la alberca, como te sentiste, objetivos cumplidos." /></Label>
        <Textarea
          {...form.register("notes")}
          rows={2}
          maxLength={500}
          className="mt-1"
          placeholder="Como te fue en la alberca?"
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
