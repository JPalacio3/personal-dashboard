"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm, Controller, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PlusIcon, TrashIcon, XMarkIcon, DocumentDuplicateIcon } from '@heroicons/react/24/outline'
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
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion'
import SmartCombobox from '@/components/catalog/SmartCombobox'
import NativeNumberSelect from '@/components/ui/native-number-select'
import WeightSelect from '@/components/ui/weight-select'
import UnsavedChangesDialog from '@/components/ui/UnsavedChangesDialog'
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges'
import { useKeyboardVisible } from '@/lib/hooks/useKeyboardVisible'
import { useIsClient } from '@/lib/hooks/useIsClient'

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

  // Accordion open state — creation mode: open the default (first) exercise so
  // it's ready to edit. Edit mode: start all collapsed so the user can scan
  // the summary of each exercise first.
  const [openItems, setOpenItems] = useState<string[]>(() =>
    !initialData && fields.length > 0 ? [fields[0].id] : []
  )
  const isKeyboardVisible = useKeyboardVisible()
  const exercisesContainerRef = useRef<HTMLDivElement>(null)

  // Portal the FAB to document.body so that `position: fixed` resolves against
  // the real viewport instead of the transformed DialogContent (shadcn applies
  // `translate-*` which creates a containing block for fixed descendants — in
  // Brave this makes the FAB land at the top of the screen instead of bottom).
  const portalMounted = useIsClient()

  // Opens the AccordionItem at the given index and scrolls it into view.
  // Uses a data attribute instead of relying on the new field.id (which isn't
  // available until React Hook Form processes the append on the next render).
  const openAndScrollToIndex = (index: number) => {
    setTimeout(() => {
      const el = exercisesContainerRef.current?.querySelector(
        `[data-exercise-index="${index}"]`
      ) as HTMLElement | null
      if (!el) return
      const trigger = el.querySelector('[data-state]') as HTMLElement | null
      if (trigger?.getAttribute('data-state') === 'closed') trigger.click()
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  // Marks that the newly-appended exercise should be auto-opened once React
  // has rendered it. Opening is done via state in an effect below — not via
  // DOM .click() — so no focus moves to the trigger button (which would
  // otherwise break Radix Dialog's focus trap and make `useKeyboardAwareScroll`
  // scroll the view to the first form input).
  const pendingOpenLastRef = useRef(false)

  const addExercise = () => {
    pendingOpenLastRef.current = true
    append({
      exerciseTypeId: null,
      muscleGroupId: null,
      equipmentId: null,
      sets: 3,
      reps: 10,
      weight: null,
      weightUnit: "kg" as const,
      notes: null,
      sortOrder: fields.length,
    })
  }

  useEffect(() => {
    if (!pendingOpenLastRef.current || fields.length === 0) return
    pendingOpenLastRef.current = false
    const lastId = fields[fields.length - 1].id
    setOpenItems((prev) => (prev.includes(lastId) ? prev : [...prev, lastId]))
  }, [fields])

  const duplicateExercise = (index: number) => {
    const current = form.getValues(`exercises.${index}`)
    const newIndex = fields.length
    append({ ...current, sortOrder: newIndex })
    openAndScrollToIndex(newIndex)
  }

  // When submit fails, auto-expand any exercise that has validation errors and
  // scroll to the first one. Hooked into react-hook-form's onInvalid callback
  // (see <form onSubmit> below) so the state update happens in an event handler
  // rather than in an effect. Wrapped in useCallback so the React Compiler can
  // see that the ref access only happens inside an event handler.
  const handleInvalidSubmit = useCallback(() => {
    const exErrs = form.formState.errors.exercises as
      | Record<number, unknown>
      | undefined
    if (!exErrs) return
    const badIndices: number[] = []
    for (let i = 0; i < fields.length; i++) {
      if (exErrs[i]) badIndices.push(i)
    }
    const badIds = badIndices
      .map((i) => fields[i]?.id)
      .filter((id): id is string => Boolean(id))
    if (badIds.length > 0) {
      setOpenItems((prev) => Array.from(new Set([...prev, ...badIds])))
    }
    const firstBadIndex = badIndices[0]
    if (firstBadIndex !== undefined) {
      setTimeout(() => {
        const el = exercisesContainerRef.current?.querySelector(
          `[data-exercise-index="${firstBadIndex}"]`
        ) as HTMLElement | null
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 50)
    }
  }, [fields, form.formState.errors.exercises])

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
    // react-hook-form's handleSubmit only calls onInvalid during the submit
    // event, never during render — so the ref read inside handleInvalidSubmit
    // is safe. The static analyzer can't see through handleSubmit.
    // eslint-disable-next-line react-hooks/refs
    <form onSubmit={form.handleSubmit(onSubmit, handleInvalidSubmit)} className="space-y-4">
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
          <Label>Ejercicios * <span className="text-xs font-normal text-gray-500">({fields.length})</span></Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={addExercise}
            className="text-blue-600 dark:text-blue-400"
          >
            <PlusIcon className="h-4 w-4 mr-1" />
            Agregar
          </Button>
        </div>

        {form.formState.errors.exercises?.root && (
          <p className="text-sm text-red-600 mb-2">{form.formState.errors.exercises.root.message}</p>
        )}

        <div ref={exercisesContainerRef}>
          <Accordion
            type="multiple"
            value={openItems}
            onValueChange={setOpenItems}
            className="space-y-2"
          >
            {fields.map((field, index) => {
              const ex = watchedExercises?.[index]
              const hasError = !!form.formState.errors.exercises?.[index]
              const summary = ex?.exerciseTypeId
                ? `${ex.sets || '-'}x${ex.reps || '-'}${
                    ex.weight ? ` · ${ex.weight}${ex.weightUnit || 'kg'}` : ''
                  }`
                : 'Sin configurar'
              return (
                <AccordionItem
                  key={field.id}
                  value={field.id}
                  data-exercise-index={index}
                  className="border border-gray-200 dark:border-gray-700 rounded-md px-3 data-[state=open]:pb-3"
                >
                  <div className="flex items-center gap-1">
                    <AccordionTrigger className="flex-1 py-3 hover:no-underline">
                      <div className="flex flex-col items-start text-left">
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          Ejercicio {index + 1}
                          {hasError && (
                            <span className="ml-2 text-xs text-red-600">• errores</span>
                          )}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">{summary}</span>
                      </div>
                    </AccordionTrigger>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation()
                        duplicateExercise(index)
                      }}
                      className="h-7 w-7 text-gray-500 shrink-0"
                      title="Duplicar"
                    >
                      <DocumentDuplicateIcon className="h-4 w-4" />
                    </Button>
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          remove(index)
                        }}
                        className="h-7 w-7 text-red-500 shrink-0"
                        title="Eliminar"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <AccordionContent>
                    <div className="space-y-2">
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
                  </AccordionContent>
                </AccordionItem>
              )
            })}
          </Accordion>
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={() => requestNavigation(onCancel)}>Cancelar</Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Guardando...' : initialData ? 'Actualizar' : 'Crear'}
        </Button>
      </div>

      {/* Floating Action Button — portalled to body so it escapes the
          DialogContent's transform-induced containing block (fixes Brave
          where the FAB was landing at the top of the viewport). Visible on
          mobile and desktop; on mobile only it hides when the virtual
          keyboard is visible via `max-sm:hidden`. */}
      {portalMounted && createPortal(
        <button
          type="button"
          data-gym-fab="true"
          // Prevent the button from stealing focus on tap. Without this, the
          // FAB (portalled to document.body, outside Radix's FocusScope) would
          // take focus on click → Radix detects "focus left trap" → reclaims
          // focus to the first tabbable element inside the dialog (the Name
          // input) → useKeyboardAwareScroll scrolls the container up to it.
          onPointerDown={(e) => e.preventDefault()}
          onClick={addExercise}
          aria-label="Agregar ejercicio"
          className={`fixed bottom-24 right-4 sm:bottom-6 sm:right-6 z-[60] w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center transition-colors pointer-events-auto ${isKeyboardVisible ? 'max-sm:hidden' : ''}`}
        >
          <PlusIcon className="h-7 w-7" />
        </button>,
        document.body
      )}

      <UnsavedChangesDialog
        open={showDialog}
        onConfirm={confirmNavigation}
        onCancel={cancelNavigation}
      />
    </form>
  )
}
