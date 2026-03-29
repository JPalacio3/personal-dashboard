"use client"

import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'

const difficultyLabels: Record<string, string> = {
  BEGINNER: 'Principiante',
  INTERMEDIATE: 'Intermedio',
  ADVANCED: 'Avanzado',
}

const difficultyColors: Record<string, string> = {
  BEGINNER: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300',
  INTERMEDIATE: 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300',
  ADVANCED: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300',
}

interface TemplateCardProps {
  template: {
    id: string
    name: string
    description: string | null
    type: string
    difficulty: string | null
    isPublic: boolean
    tags: string[]
    exercises: Array<unknown>
    cardioTarget: unknown | null
    user: { name: string | null } | null
  }
  isOwner: boolean
  onEdit: () => void
  onDelete: () => void
}

export default function TemplateCard({ template, isOwner, onEdit, onDelete }: TemplateCardProps) {
  const isCardio = template.type !== 'GYM'
  const exerciseCount = template.exercises.length
  const hasCardioTarget = !!template.cardioTarget

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-2 bg-white dark:bg-gray-800">
      <div className="flex justify-between items-start">
        <h4 className="font-semibold text-gray-900 dark:text-white truncate pr-2">
          {template.name}
        </h4>
        {isOwner && (
          <div className="flex gap-1 shrink-0">
            <Button type="button" variant="ghost" size="icon" onClick={onEdit} className="h-8 w-8 text-blue-600 hover:text-blue-700 dark:text-blue-400">
              <PencilIcon className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={onDelete} className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400">
              <TrashIcon className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {template.description && (
        <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2">{template.description}</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {template.difficulty && (
          <span className={`px-2 py-0.5 text-xs rounded-full ${difficultyColors[template.difficulty]}`}>
            {difficultyLabels[template.difficulty]}
          </span>
        )}
        {template.isPublic && (
          <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">
            Publico
          </span>
        )}
      </div>

      <p className="text-xs text-gray-400 dark:text-gray-500">
        {isCardio
          ? (hasCardioTarget ? 'Con objetivos' : 'Sin objetivos')
          : `${exerciseCount} ejercicio${exerciseCount !== 1 ? 's' : ''}`
        }
      </p>

      {template.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {template.tags.map((tag, idx) => (
            <span key={idx} className="px-1.5 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
