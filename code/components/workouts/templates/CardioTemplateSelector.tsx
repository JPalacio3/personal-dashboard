"use client"

import { useState, useEffect, useRef } from 'react'
import { ChevronUpDownIcon } from '@heroicons/react/24/outline'

type CardioType = "SWIMMING" | "RUNNING" | "CYCLING"

interface CardioTemplate {
  id: string
  name: string
  description: string | null
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null
  isPublic: boolean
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
  user: { name: string | null } | null
}

export interface CardioTemplateData {
  name: string
  duration?: number | null
  distance?: number | null
  caloriesBurned?: number | null
  avgHeartRate?: number | null
  // Swimming
  laps?: number | null
  poolSize?: string | null
  strokeType?: string | null
  // Running
  pace?: number | null
  elevationGain?: number | null
  // Cycling
  avgSpeed?: number | null
  maxSpeed?: number | null
}

interface CardioTemplateSelectorProps {
  workoutType: CardioType
  onTemplateLoad: (data: CardioTemplateData) => void
  className?: string
}

const difficultyColors: Record<string, string> = {
  BEGINNER: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300',
  INTERMEDIATE: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300',
  ADVANCED: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300',
}

const difficultyLabels: Record<string, string> = {
  BEGINNER: 'Principiante',
  INTERMEDIATE: 'Intermedio',
  ADVANCED: 'Avanzado',
}

export default function CardioTemplateSelector({
  workoutType,
  onTemplateLoad,
  className = '',
}: CardioTemplateSelectorProps) {
  const [templates, setTemplates] = useState<CardioTemplate[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<CardioTemplate | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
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
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error desconocido')
          setTemplates([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [workoutType])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSelect = (template: CardioTemplate) => {
    setSelectedTemplate(template)
    setIsOpen(false)

    const target = template.cardioTarget
    onTemplateLoad({
      name: template.name,
      duration: target?.duration,
      distance: target?.distance,
      caloriesBurned: target?.caloriesBurned,
      avgHeartRate: target?.avgHeartRate,
      laps: target?.laps,
      poolSize: target?.poolSize?.toString(),
      strokeType: target?.strokeType,
      pace: target?.pace,
      elevationGain: target?.elevationGain,
      avgSpeed: target?.avgSpeed,
      maxSpeed: target?.maxSpeed,
    })
  }

  if (templates.length === 0 && !loading) return null

  return (
    <div ref={dropdownRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={loading}
        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md flex items-center justify-between bg-white dark:bg-gray-800 hover:border-gray-400 dark:hover:border-gray-500 disabled:bg-gray-100 dark:disabled:bg-gray-700 disabled:cursor-not-allowed"
      >
        <span className={selectedTemplate ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}>
          {loading
            ? 'Cargando templates...'
            : selectedTemplate
              ? selectedTemplate.name
              : 'Cargar desde template...'
          }
        </span>
        <ChevronUpDownIcon className="h-5 w-5 text-gray-400 dark:text-gray-500" />
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md shadow-lg max-h-60 overflow-auto">
          {error && (
            <div className="px-3 py-2 text-sm text-red-600">{error}</div>
          )}

          {!loading && !error && templates.length === 0 && (
            <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
              No hay templates disponibles
            </div>
          )}

          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => handleSelect(template)}
              className="w-full px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700 flex flex-col"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm text-gray-900 dark:text-white">
                  {template.name}
                </span>
                <div className="flex items-center gap-1">
                  {template.difficulty && (
                    <span className={`px-1.5 py-0.5 text-xs rounded-full ${difficultyColors[template.difficulty]}`}>
                      {difficultyLabels[template.difficulty]}
                    </span>
                  )}
                  {template.isPublic && (
                    <span className="px-1.5 py-0.5 text-xs rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">
                      Publico
                    </span>
                  )}
                </div>
              </div>
              {template.description && (
                <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {template.description}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
