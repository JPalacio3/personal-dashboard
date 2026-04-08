"use client"

import { useState, useEffect } from 'react'
import { useForm, Controller, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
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
import SmartCombobox from '@/components/catalog/SmartCombobox'
import NativeNumberSelect from '@/components/ui/native-number-select'
import WeightSelect from '@/components/ui/weight-select'
import UnsavedChangesDialog from '@/components/ui/UnsavedChangesDialog'
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges'

const exerciseSchema = z.object({
  exerciseTypeId: z.string().nullable(),
  muscleGroupId: z.string().nullable(),
  equipmentId: z.string().nullable(),
  sets: z.number().int().min(1).max(20),
  reps: z.number().int().min(1).max(100),
  weight: z.number().min(0).nullable(),
  weightUnit: z.enum(["kg", "lbs"]).default("kg"),
  notes: z.string().max(200).nullable(),
  sortOrder: z.number().int().min(0).default(0),
})

const gymTemplateSchema = z.object({
  name: z.string().min(3, "Minimo 3 caracteres").max(100),
  description: z.string().max(500).nullable(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).nullable(),
  isPublic: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  exercises: z.array(exerciseSchema).min(1, "Al menos un ejercicio requerido"),
})

type GymTemplateFormData = z.infer<typeof gymTemplateSchema>

interface GymTemplateFormProps {
  initialData?: {
    name: string
    description: string | null
    difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null
    isPublic: boolean
    tags: string[]
    exercises: Array<{
      exerciseTypeId: string | null
      muscleGroupId: string | null
      equipmentId: string | null
      sets: number
      reps: number
      weight: number | null
      weightUnit?: string
      notes: string | null
      sortOrder: number
    }>
  }
  onSubmit: (data: GymTemplateFormData) => Promise<void>
  onCancel: () => void
  loading: boolean
  onDirtyChange?: (dirty: boolean) => void
}

export default function GymTemplateForm({ initialData, onSubmit, onCancel, loading, onDirtyChange }: GymTemplateFormProps) {
  const [tagInput, setTagInput] = useState('')

  const form = useForm<GymTemplateFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(gymTemplateSchema) as any,
    defaultValues: initialData ? {
      ...initialData,
      exercises: initialData.exercises.map(ex => ({
        ...ex,
        weightUnit: (ex.weightUnit as "kg" | "lbs") || "kg",
      })),
    } : {
      name: '',
      description: null,
      difficulty: null,
      isPublic: false,
      tags: [],
      exercises: [{
        exerciseTypeId: null,
        muscleGroupId: null,
        equipmentId: null,
        sets: 3,
        reps: 10,
        weight: null,
        weightUnit: "kg" as const,
        notes: null,
        sortOrder: 0,
      }],
    },
  })

  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(form.formState.isDirty)

  useEffect(() => {
    onDirtyChange?.(form.formState.isDirty)
  }, [form.formState.isDirty, onDirtyChange])

  const difficulty = useWatch({ control: form.control, name: 'difficulty' })
  const tags = useWatch({ control: form.control, name: 'tags' })
  const watchedExercises = useWatch({ control: form.control, name: 'exercises' })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'exercises',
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

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

      {/* Exercises */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <Label>Ejercicios *</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => append({
              exerciseTypeId: null, muscleGroupId: null, equipmentId: null,
              sets: 3, reps: 10, weight: null, weightUnit: "kg", notes: null, sortOrder: fields.length,
            })}
            className="text-blue-600 dark:text-blue-400"
          >
            <PlusIcon className="h-4 w-4 mr-1" />
            Agregar
          </Button>
        </div>

        {form.formState.errors.exercises?.root && (
          <p className="text-sm text-red-600 mb-2">{form.formState.errors.exercises.root.message}</p>
        )}

        <div className="space-y-3">
          {fields.map((field, index) => (
            <div key={field.id} className="border border-gray-200 dark:border-gray-700 rounded-md p-3 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Ejercicio {index + 1}</span>
                {fields.length > 1 && (
                  <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)} className="h-7 w-7 text-red-500">
                    <TrashIcon className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <Controller
                  name={`exercises.${index}.exerciseTypeId`}
                  control={form.control}
                  render={({ field: f }) => (
                    <div>
                      <Label className="text-xs">Tipo de Ejercicio</Label>
                      <SmartCombobox catalogType="exercise_category" value={f.value || ''} onChange={f.onChange} placeholder="Seleccionar ejercicio" />
                    </div>
                  )}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Controller
                    name={`exercises.${index}.muscleGroupId`}
                    control={form.control}
                    render={({ field: f }) => (
                      <div>
                        <Label className="text-xs">Musculo</Label>
                        <SmartCombobox catalogType="muscle_group" value={f.value || ''} onChange={f.onChange} placeholder="Musculo" />
                      </div>
                    )}
                  />
                  <Controller
                    name={`exercises.${index}.equipmentId`}
                    control={form.control}
                    render={({ field: f }) => (
                      <div>
                        <Label className="text-xs">Equipo</Label>
                        <SmartCombobox catalogType="equipment_type" value={f.value || ''} onChange={f.onChange} placeholder="Equipo" />
                      </div>
                    )}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Controller
                  name={`exercises.${index}.sets`}
                  control={form.control}
                  render={({ field: f }) => (
                    <div>
                      <Label className="text-xs">Sets</Label>
                      <NativeNumberSelect
                        value={f.value || ""}
                        onValueChange={(v) => f.onChange(Number(v))}
                        min={1}
                        max={20}
                        placeholder="-"
                      />
                    </div>
                  )}
                />
                <Controller
                  name={`exercises.${index}.reps`}
                  control={form.control}
                  render={({ field: f }) => (
                    <div>
                      <Label className="text-xs">Reps</Label>
                      <NativeNumberSelect
                        value={f.value || ""}
                        onValueChange={(v) => f.onChange(Number(v))}
                        min={1}
                        max={30}
                        placeholder="-"
                      />
                    </div>
                  )}
                />
                <Controller
                  name={`exercises.${index}.weight`}
                  control={form.control}
                  render={({ field: wf }) => {
                    const unitValue = watchedExercises?.[index]?.weightUnit || "kg"
                    return (
                      <div>
                        <Label className="text-xs">Peso</Label>
                        <div className="flex gap-1">
                          <WeightSelect
                            value={wf.value}
                            onValueChange={(v) => wf.onChange(v)}
                            unit={unitValue as "kg" | "lbs"}
                          />
                          <Controller
                            name={`exercises.${index}.weightUnit`}
                            control={form.control}
                            render={({ field: uf }) => (
                              <Select value={uf.value || "kg"} onValueChange={uf.onChange}>
                                <SelectTrigger className="h-8 text-sm w-[60px] shrink-0">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="kg">kg</SelectItem>
                                  <SelectItem value="lbs">lbs</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                          />
                        </div>
                      </div>
                    )
                  }}
                />
              </div>
            </div>
          ))}
        </div>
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
