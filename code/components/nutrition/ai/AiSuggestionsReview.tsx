"use client"

import { useState } from "react"
import { CheckCircleIcon, XMarkIcon, TrashIcon } from "@heroicons/react/24/outline"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { computeFoodRating, RATING_COLORS, RATING_LABELS } from "@/lib/nutrition/food-rating"
import type { ParsedFoodItem } from "@/lib/nutrition/ai-logger"

interface AiSuggestionsReviewProps {
  initialFoods: ParsedFoodItem[]
  notes?: string | null
  onAccept: (foods: ParsedFoodItem[]) => void
  onCancel: () => void
}

export default function AiSuggestionsReview({
  initialFoods,
  notes,
  onAccept,
  onCancel,
}: AiSuggestionsReviewProps) {
  // Initialize from props once. The parent remounts the component on a new
  // poll cycle, so we don't need to re-sync via useEffect — and doing so
  // would clobber the user's manual edits.
  const [foods, setFoods] = useState<ParsedFoodItem[]>(initialFoods)

  const updateField = <K extends keyof ParsedFoodItem>(
    index: number,
    key: K,
    value: ParsedFoodItem[K],
  ) => {
    setFoods((prev) => prev.map((f, i) => (i === index ? { ...f, [key]: value } : f)))
  }

  const removeFood = (index: number) => {
    setFoods((prev) => prev.filter((_, i) => i !== index))
  }

  const handleAccept = () => {
    onAccept(foods)
  }

  return (
    <div className="space-y-3 rounded-md border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-900 dark:text-white">
            Sugerencias de la AI ({foods.length})
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Revisa y ajusta antes de aplicarlas al formulario.
          </p>
          {notes && (
            <p className="mt-1 text-xs italic text-gray-600 dark:text-gray-400">“{notes}”</p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onCancel} className="h-7 w-7">
          <XMarkIcon className="h-4 w-4" />
        </Button>
      </div>

      {foods.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">
          Sin sugerencias. Cancela y prueba con otra entrada.
        </p>
      ) : (
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {foods.map((food, index) => {
            const rating = computeFoodRating(food)
            const colors = rating.rating ? RATING_COLORS[rating.rating] : null
            return (
              <div
                key={index}
                className="rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={food.name}
                    onChange={(e) => updateField(index, "name", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Nombre"
                  />
                  {rating.rating && colors && (
                    <span
                      title={rating.reason}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${colors.bg} ${colors.text} border ${colors.border}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${colors.dot}`} />
                      {RATING_LABELS[rating.rating]}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeFood(index)}
                    className="h-7 w-7 text-red-600 hover:text-red-700"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  <div className="col-span-2">
                    <Label className="text-[10px] text-gray-500">Cantidad</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      value={food.quantity}
                      onChange={(e) =>
                        updateField(index, "quantity", Number(e.target.value) || 0)
                      }
                      className="h-7 text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] text-gray-500">Unidad</Label>
                    <Input
                      value={food.unit}
                      onChange={(e) => updateField(index, "unit", e.target.value)}
                      className="h-7 text-xs"
                    />
                  </div>
                  <NumField
                    label="Cal"
                    value={food.calories}
                    onChange={(v) => updateField(index, "calories", v)}
                  />
                  <NumField
                    label="Prot"
                    value={food.protein}
                    onChange={(v) => updateField(index, "protein", v)}
                  />
                  <NumField
                    label="Carbs"
                    value={food.carbs}
                    onChange={(v) => updateField(index, "carbs", v)}
                  />
                  <div className="col-span-1">
                    <Label className="text-[10px] text-gray-500">Grasas</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      value={food.fats ?? ""}
                      onChange={(e) =>
                        updateField(
                          index,
                          "fats",
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                      className="h-7 text-xs"
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onCancel}>
          Descartar
        </Button>
        <Button
          type="button"
          onClick={handleAccept}
          disabled={foods.length === 0}
          className="flex-1 bg-emerald-600 hover:bg-emerald-700"
        >
          <CheckCircleIcon className="h-4 w-4 mr-1" />
          Usar {foods.length} alimento{foods.length === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  )
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <div>
      <Label className="text-[10px] text-gray-500">{label}</Label>
      <Input
        type="number"
        step="0.1"
        min="0"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className="h-7 text-xs"
      />
    </div>
  )
}
