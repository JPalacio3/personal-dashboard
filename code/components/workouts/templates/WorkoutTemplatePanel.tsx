"use client"

import { useState, useEffect } from 'react'
import { PlusIcon, BookOpenIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import TemplateCard from './TemplateCard'
import GymTemplateForm from './GymTemplateForm'
import CardioTemplateForm from './CardioTemplateForm'
import { useKeyboardAwareScroll } from '@/lib/hooks/useKeyboardAwareScroll'
import UnsavedChangesDialog from '@/components/ui/UnsavedChangesDialog'

type WorkoutType = "GYM" | "SWIMMING" | "RUNNING" | "CYCLING"

interface Template {
  id: string
  name: string
  description: string | null
  type: string
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null
  isPublic: boolean
  tags: string[]
  userId: string | null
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
  cardioTarget: {
    duration?: number | null
    distance?: number | null
    distanceUnit?: string | null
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
  user: { name: string | null } | null
  createdAt: string
  updatedAt: string
}

const typeLabels: Record<WorkoutType, string> = {
  GYM: 'Gimnasio',
  SWIMMING: 'Natacion',
  RUNNING: 'Correr',
  CYCLING: 'Ciclismo',
}

interface WorkoutTemplatePanelProps {
  workoutType: WorkoutType
  currentUserId: string
}

export default function WorkoutTemplatePanel({ workoutType, currentUserId }: WorkoutTemplatePanelProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null)
  const [formDirty, setFormDirty] = useState(false)

  const dialogContentRef = useKeyboardAwareScroll(dialogOpen)

  const isGym = workoutType === "GYM"

  // Fetch templates only while the sheet is open. State writes happen inside the
  // async IIFE (after the first await) so the effect body stays free of
  // synchronous setState.
  useEffect(() => {
    if (!sheetOpen) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/templates/workouts?type=${workoutType}`)
        if (!res.ok) throw new Error('Error cargando templates')
        const data = await res.json()
        if (!cancelled) setTemplates(data.templates || [])
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error desconocido')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [sheetOpen, workoutType])

  const openCreate = () => {
    setEditingTemplate(null)
    setFormDirty(false)
    setDialogOpen(true)
  }

  const openEdit = (template: Template) => {
    setEditingTemplate(template)
    setFormDirty(false)
    setDialogOpen(true)
  }

  const [showCloseConfirm, setShowCloseConfirm] = useState(false)

  // Intercept Dialog close (X button, overlay click, Escape) — if form is dirty, block it
  const handleDialogOpenChange = (open: boolean) => {
    if (!open && formDirty) {
      setShowCloseConfirm(true)
      return
    }
    setDialogOpen(open)
  }

  const confirmClose = () => {
    setShowCloseConfirm(false)
    setFormDirty(false)
    setDialogOpen(false)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('¿Eliminar este template?')) return
    try {
      const res = await fetch(`/api/templates/workouts/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Error eliminando template')
      setTemplates(prev => prev.filter(t => t.id !== id))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleGymSubmit = async (data: any) => {
    setSaving(true)
    setError(null)
    try {
      const payload = { ...data, type: "GYM" }
      const url = editingTemplate
        ? `/api/templates/workouts/${editingTemplate.id}`
        : '/api/templates/workouts'
      const res = await fetch(url, {
        method: editingTemplate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.error || 'Error guardando template')
      }
      const result = await res.json()
      if (editingTemplate) {
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? result.template : t))
      } else {
        setTemplates(prev => [result.template, ...prev])
      }
      setDialogOpen(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setSaving(false)
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleCardioSubmit = async (data: any) => {
    setSaving(true)
    setError(null)
    try {
      const distanceUnit = workoutType === "SWIMMING" ? "m" : "km"
      const payload = {
        ...data,
        type: workoutType,
        cardioTarget: {
          ...data.cardioTarget,
          distanceUnit,
        },
      }
      const url = editingTemplate
        ? `/api/templates/workouts/${editingTemplate.id}`
        : '/api/templates/workouts'
      const res = await fetch(url, {
        method: editingTemplate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.error || 'Error guardando template')
      }
      const result = await res.json()
      if (editingTemplate) {
        setTemplates(prev => prev.map(t => t.id === editingTemplate.id ? result.template : t))
      } else {
        setTemplates(prev => [result.template, ...prev])
      }
      setDialogOpen(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {/* Trigger Button */}
      <Button
        onClick={() => setSheetOpen(true)}
        className="gap-2 bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
      >
        <BookOpenIcon className="h-4 w-4" />
        <span className="hidden sm:inline">Templates</span>
      </Button>

      {/* Sheet Panel */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Templates de {typeLabels[workoutType]}</SheetTitle>
            <SheetDescription>Gestiona tus templates de entrenamiento</SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            {/* Create button */}
            <Button onClick={openCreate} className="w-full gap-2">
              <PlusIcon className="h-4 w-4" />
              Crear Template
            </Button>

            {/* Error */}
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-3 py-2 rounded-md text-sm">
                {error}
              </div>
            )}

            {/* Loading */}
            {loading ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400 text-sm">
                Cargando templates...
              </div>
            ) : templates.length === 0 ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400 text-sm">
                No hay templates de {typeLabels[workoutType].toLowerCase()} aun
              </div>
            ) : (
              <div className="space-y-3">
                {templates.map(template => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    isOwner={template.userId === currentUserId}
                    onEdit={() => openEdit(template)}
                    onDelete={() => handleDelete(template.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          ref={dialogContentRef}
          className="left-0 top-0 translate-x-0 translate-y-0 w-full h-[100dvh] max-h-[100dvh] rounded-none p-4 sm:left-[50%] sm:top-[50%] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:w-full sm:max-w-lg sm:h-auto sm:max-h-[90vh] sm:rounded-lg sm:p-6 overflow-y-auto"
          onPointerDownOutside={(e) => {
            const target = e.target as HTMLElement | null
            if (target?.closest('[data-gym-fab="true"]')) {
              e.preventDefault()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editingTemplate ? 'Editar Template' : 'Crear Template'} — {typeLabels[workoutType]}
            </DialogTitle>
            <DialogDescription>
              {isGym
                ? 'Define los ejercicios de tu template'
                : 'Define los objetivos de tu sesion'
              }
            </DialogDescription>
          </DialogHeader>

          {isGym ? (
            <GymTemplateForm
              initialData={editingTemplate ? {
                name: editingTemplate.name,
                description: editingTemplate.description,
                difficulty: editingTemplate.difficulty,
                isPublic: editingTemplate.isPublic,
                tags: editingTemplate.tags,
                exercises: editingTemplate.exercises.map(ex => ({
                  ...ex,
                  weightUnit: ex.weightUnit || "kg",
                })),
              } : undefined}
              onSubmit={handleGymSubmit}
              onCancel={() => setDialogOpen(false)}
              loading={saving}
              onDirtyChange={setFormDirty}
            />
          ) : (
            <CardioTemplateForm
              workoutType={workoutType as "SWIMMING" | "RUNNING" | "CYCLING"}
              initialData={editingTemplate ? {
                name: editingTemplate.name,
                description: editingTemplate.description,
                difficulty: editingTemplate.difficulty,
                isPublic: editingTemplate.isPublic,
                tags: editingTemplate.tags,
                cardioTarget: editingTemplate.cardioTarget,
              } : undefined}
              onSubmit={handleCardioSubmit}
              onCancel={() => setDialogOpen(false)}
              loading={saving}
              onDirtyChange={setFormDirty}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog for X/overlay/Escape close when form is dirty */}
      <UnsavedChangesDialog
        open={showCloseConfirm}
        onConfirm={confirmClose}
        onCancel={() => setShowCloseConfirm(false)}
      />
    </>
  )
}
