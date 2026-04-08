"use client"

import { useState, useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import NativeNumberSelect from '@/components/ui/native-number-select'
import UnsavedChangesDialog from '@/components/ui/UnsavedChangesDialog'
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges'

const cardioTargetSchema = z.object({
  duration: z.number().int().min(1).max(600).nullable().optional(),
  distance: z.number().min(0).nullable().optional(),
  caloriesBurned: z.number().int().min(0).nullable().optional(),
  avgHeartRate: z.number().int().min(30).max(250).nullable().optional(),
  // Swimming
  laps: z.number().int().min(0).nullable().optional(),
  poolSize: z.number().int().nullable().optional(),
  strokeType: z.enum(["FREESTYLE", "BACKSTROKE", "BREASTSTROKE", "BUTTERFLY", "MIXED"]).nullable().optional(),
  // Running
  pace: z.number().min(0).nullable().optional(),
  elevationGain: z.number().min(0).nullable().optional(),
  // Cycling
  avgSpeed: z.number().min(0).nullable().optional(),
  maxSpeed: z.number().min(0).nullable().optional(),
})

const cardioTemplateSchema = z.object({
  name: z.string().min(3, "Minimo 3 caracteres").max(100),
  description: z.string().max(500).nullable(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).nullable(),
  isPublic: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  cardioTarget: cardioTargetSchema,
})

type CardioTemplateFormData = z.infer<typeof cardioTemplateSchema>

type CardioType = "SWIMMING" | "RUNNING" | "CYCLING"

const strokeLabels: Record<string, string> = {
  FREESTYLE: 'Libre',
  BACKSTROKE: 'Dorso',
  BREASTSTROKE: 'Pecho',
  BUTTERFLY: 'Mariposa',
  MIXED: 'Mixto',
}

interface CardioTemplateFormProps {
  workoutType: CardioType
  initialData?: {
    name: string
    description: string | null
    difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null
    isPublic: boolean
    tags: string[]
    cardioTarget: {
      duration?: number | null
      distance?: number | null
      caloriesBurned?: number | null
      avgHeartRate?: number | null
      laps?: number | null
      poolSize?: number | null
      strokeType?: string | null
      pace?: number | null
      elevationGain?: number | null
      avgSpeed?: number | null
      maxSpeed?: number | null
    } | null
  }
  onSubmit: (data: CardioTemplateFormData) => Promise<void>
  onCancel: () => void
  loading: boolean
  onDirtyChange?: (dirty: boolean) => void
}

export default function CardioTemplateForm({ workoutType, initialData, onSubmit, onCancel, loading, onDirtyChange }: CardioTemplateFormProps) {
  const [tagInput, setTagInput] = useState('')

  const form = useForm<CardioTemplateFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(cardioTemplateSchema) as any,
    defaultValues: initialData ? {
      name: initialData.name,
      description: initialData.description,
      difficulty: initialData.difficulty,
      isPublic: initialData.isPublic,
      tags: initialData.tags,
      cardioTarget: initialData.cardioTarget ? {
        ...initialData.cardioTarget,
        strokeType: initialData.cardioTarget.strokeType as CardioTemplateFormData["cardioTarget"]["strokeType"],
      } : {},
    } : {
      name: '',
      description: null,
      difficulty: null,
      isPublic: false,
      tags: [],
      cardioTarget: {},
    },
  })

  const addTag = () => {
    if (!tagInput.trim()) return
    const current = form.getValues('tags')
    if (!current.includes(tagInput.trim())) {
      form.setValue('tags', [...current, tagInput.trim()])
      setTagInput('')
    }
  }

  const removeTag = (tag: string) => {
    form.setValue('tags', form.getValues('tags').filter(t => t !== tag))
  }

  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(form.formState.isDirty)

  useEffect(() => {
    onDirtyChange?.(form.formState.isDirty)
  }, [form.formState.isDirty, onDirtyChange])

  const difficulty = useWatch({ control: form.control, name: 'difficulty' })
  const tags = useWatch({ control: form.control, name: 'tags' })
  const poolSize = useWatch({ control: form.control, name: 'cardioTarget.poolSize' })
  const strokeType = useWatch({ control: form.control, name: 'cardioTarget.strokeType' })
  const ctDuration = useWatch({ control: form.control, name: 'cardioTarget.duration' })
  const ctCalories = useWatch({ control: form.control, name: 'cardioTarget.caloriesBurned' })
  const ctHeartRate = useWatch({ control: form.control, name: 'cardioTarget.avgHeartRate' })
  const ctLaps = useWatch({ control: form.control, name: 'cardioTarget.laps' })
  const ctElevation = useWatch({ control: form.control, name: 'cardioTarget.elevationGain' })

  const distanceUnit = workoutType === "SWIMMING" ? "metros" : "km"

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleFormSubmit = form.handleSubmit(onSubmit as any)

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      {/* Name */}
      <div>
        <Label>Nombre *</Label>
        <Input {...form.register('name')} className="mt-1" />
        {form.formState.errors.name && (
          <p className="text-sm text-red-600 mt-1">{form.formState.errors.name.message}</p>
        )}
      </div>

      {/* Description */}
      <div>
        <Label>Descripcion</Label>
        <Textarea {...form.register('description')} rows={2} className="mt-1" />
      </div>

      {/* Difficulty + Public */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Dificultad</Label>
          <Select
            value={difficulty || ''}
            onValueChange={(val) => form.setValue('difficulty', val as "BEGINNER" | "INTERMEDIATE" | "ADVANCED", { shouldValidate: true })}
          >
            <SelectTrigger className="mt-1">
              <SelectValue placeholder="Sin especificar" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="BEGINNER">Principiante</SelectItem>
              <SelectItem value="INTERMEDIATE">Intermedio</SelectItem>
              <SelectItem value="ADVANCED">Avanzado</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input {...form.register('isPublic')} type="checkbox" className="h-4 w-4 text-blue-600 border-gray-300 rounded" />
            Publico
          </label>
        </div>
      </div>

      {/* Tags */}
      <div>
        <Label>Tags</Label>
        <div className="flex gap-2 mt-1">
          <Input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
            placeholder="Agregar tag..."
            className="flex-1"
          />
          <Button type="button" variant="outline" size="sm" onClick={addTag}>Agregar</Button>
        </div>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {tags.map((tag, idx) => (
              <span key={idx} className="px-2 py-0.5 text-xs rounded bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 flex items-center gap-1">
                #{tag}
                <button type="button" onClick={() => removeTag(tag)}>
                  <XMarkIcon className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Cardio Target Fields */}
      <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Objetivos</h4>

        {/* Common fields */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">Duracion (min)</Label>
            <NativeNumberSelect
              value={ctDuration ?? ""}
              onValueChange={(v) => form.setValue('cardioTarget.duration', Number(v), { shouldDirty: true })}
              min={5}
              max={180}
              step={5}
              placeholder="min"
              className="mt-0.5"
            />
          </div>
          <div>
            <Label className="text-xs">Distancia ({distanceUnit})</Label>
            <Input
              {...form.register('cardioTarget.distance', { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? null : Number(v) })}
              type="number"
              step="0.1"
              placeholder="0"
              className="mt-0.5"
            />
          </div>
          <div>
            <Label className="text-xs">Calorias objetivo</Label>
            <NativeNumberSelect
              value={ctCalories ?? ""}
              onValueChange={(v) => form.setValue('cardioTarget.caloriesBurned', Number(v), { shouldDirty: true })}
              min={50}
              max={2000}
              step={25}
              placeholder="kcal"
              className="mt-0.5"
            />
          </div>
          <div>
            <Label className="text-xs">FC promedio (bpm)</Label>
            <NativeNumberSelect
              value={ctHeartRate ?? ""}
              onValueChange={(v) => form.setValue('cardioTarget.avgHeartRate', Number(v), { shouldDirty: true })}
              min={60}
              max={220}
              step={5}
              placeholder="bpm"
              className="mt-0.5"
            />
          </div>
        </div>

        {/* Swimming-specific */}
        {workoutType === "SWIMMING" && (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <Label className="text-xs">Largos</Label>
              <NativeNumberSelect
                value={ctLaps ?? ""}
                onValueChange={(v) => form.setValue('cardioTarget.laps', Number(v), { shouldDirty: true })}
                min={1}
                max={100}
                placeholder="largos"
                className="mt-0.5"
              />
            </div>
            <div>
              <Label className="text-xs">Piscina (m)</Label>
              <Select
                value={String(poolSize || '')}
                onValueChange={(val) => form.setValue('cardioTarget.poolSize', Number(val))}
              >
                <SelectTrigger className="mt-0.5">
                  <SelectValue placeholder="Tamano" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25m</SelectItem>
                  <SelectItem value="50">50m</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Estilo</Label>
              <Select
                value={strokeType || ''}
                onValueChange={(val) => form.setValue('cardioTarget.strokeType', val as "FREESTYLE" | "BACKSTROKE" | "BREASTSTROKE" | "BUTTERFLY" | "MIXED")}
              >
                <SelectTrigger className="mt-0.5">
                  <SelectValue placeholder="Estilo de nado" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(strokeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {/* Running-specific */}
        {workoutType === "RUNNING" && (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <Label className="text-xs">Ritmo (min/km)</Label>
              <Input
                {...form.register('cardioTarget.pace', { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? null : Number(v) })}
                type="number"
                step="0.1"
                placeholder="0"
                className="mt-0.5"
              />
            </div>
            <div>
              <Label className="text-xs">Desnivel (m)</Label>
              <NativeNumberSelect
                value={ctElevation ?? ""}
                onValueChange={(v) => form.setValue('cardioTarget.elevationGain', Number(v), { shouldDirty: true })}
                min={0}
                max={2000}
                step={25}
                placeholder="m"
                className="mt-0.5"
              />
            </div>
          </div>
        )}

        {/* Cycling-specific */}
        {workoutType === "CYCLING" && (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <Label className="text-xs">Vel. promedio (km/h)</Label>
              <Input
                {...form.register('cardioTarget.avgSpeed', { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? null : Number(v) })}
                type="number"
                step="0.1"
                placeholder="0"
                className="mt-0.5"
              />
            </div>
            <div>
              <Label className="text-xs">Vel. maxima (km/h)</Label>
              <Input
                {...form.register('cardioTarget.maxSpeed', { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? null : Number(v) })}
                type="number"
                step="0.1"
                placeholder="0"
                className="mt-0.5"
              />
            </div>
            <div>
              <Label className="text-xs">Desnivel (m)</Label>
              <NativeNumberSelect
                value={ctElevation ?? ""}
                onValueChange={(v) => form.setValue('cardioTarget.elevationGain', Number(v), { shouldDirty: true })}
                min={0}
                max={2000}
                step={25}
                placeholder="m"
                className="mt-0.5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={() => requestNavigation(onCancel)}>Cancelar</Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Guardando...' : initialData ? 'Actualizar' : 'Crear'}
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
