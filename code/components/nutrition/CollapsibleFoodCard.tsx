"use client"

import { useEffect, useRef } from "react"
import { UseFormReturn, FieldArrayWithId } from "react-hook-form"
import {
  ChevronUpIcon,
  ChevronDownIcon,
  DocumentDuplicateIcon,
  TrashIcon,
  ChevronRightIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import NativeNumberSelect from "@/components/ui/native-number-select"
import { computeFoodRating, RATING_COLORS, RATING_LABELS } from "@/lib/nutrition/food-rating"

interface MealFormData {
  name: string
  mealType: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK"
  date: string
  notes?: string
  foodItems: Array<{
    name: string
    quantity: number
    unit: string
    calories?: number | null
    protein?: number | null
    carbs?: number | null
    fats?: number | null
  }>
}

interface CollapsibleFoodCardProps {
  index: number
  totalCount: number
  form: UseFormReturn<MealFormData>
  field: FieldArrayWithId<MealFormData, "foodItems", "id">
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onDuplicate: () => void
  isFirst: boolean
  isLast: boolean
  isOpen: boolean
  onToggle: () => void
}

export default function CollapsibleFoodCard({
  index,
  totalCount,
  form,
  field: _field,
  onRemove,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  isFirst,
  isLast,
  isOpen,
  onToggle,
}: CollapsibleFoodCardProps) {
  const bodyRef = useRef<HTMLDivElement>(null)

  const foodName = form.watch(`foodItems.${index}.name`)
  const quantity = form.watch(`foodItems.${index}.quantity`)
  const unit = form.watch(`foodItems.${index}.unit`)
  const calories = form.watch(`foodItems.${index}.calories`)
  const protein = form.watch(`foodItems.${index}.protein`)
  const carbs = form.watch(`foodItems.${index}.carbs`)
  const fats = form.watch(`foodItems.${index}.fats`)

  // Live preview of the traffic-light rating so the user gets feedback while
  // typing. The persisted rating is computed server-side on submit.
  const ratingPreview = computeFoodRating({
    quantity: typeof quantity === "number" ? quantity : 0,
    unit: typeof unit === "string" ? unit : "g",
    calories,
    protein,
    carbs,
    fats,
  })
  const ratingColors = ratingPreview.rating ? RATING_COLORS[ratingPreview.rating] : null

  // Check if this food item has validation errors
  const foodErrors = form.formState.errors.foodItems?.[index]
  const hasErrors = !!foodErrors

  // Auto-expand if there are errors and card is closed
  useEffect(() => {
    if (hasErrors && !isOpen) {
      onToggle()
    }
  }, [hasErrors]) // eslint-disable-line react-hooks/exhaustive-deps

  const getSummaryText = () => {
    const parts: string[] = []
    if (calories) parts.push(`${calories} cal`)
    if (protein) parts.push(`${protein}g prot`)
    if (carbs) parts.push(`${carbs}g carbs`)
    if (fats) parts.push(`${fats}g grasas`)
    return parts.length > 0 ? parts.join(" · ") : "Sin macros"
  }

  return (
    <div
      className={`border rounded-md overflow-hidden transition-colors ${
        hasErrors && !isOpen
          ? "border-red-400 dark:border-red-600"
          : "border-gray-200 dark:border-gray-700"
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between px-4 py-3 cursor-pointer select-none transition-colors ${
          hasErrors && !isOpen
            ? "bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30"
            : "bg-gray-50 dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800"
        }`}
        onClick={onToggle}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <ChevronRightIcon
            className={`h-4 w-4 text-gray-400 transition-transform duration-200 flex-shrink-0 ${
              isOpen ? "rotate-90" : ""
            }`}
          />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">
            <span className="font-bold text-orange-600 dark:text-orange-400">
              {foodName || `Alimento #${index + 1}`}
            </span>
            {!isOpen && (
              <span className="ml-2 text-gray-500 dark:text-gray-400 font-normal">
                {getSummaryText()}
              </span>
            )}
          </span>
          {ratingPreview.rating && ratingColors && (
            <span
              title={ratingPreview.reason}
              className={`flex-shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${ratingColors.bg} ${ratingColors.text} border ${ratingColors.border}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${ratingColors.dot}`} />
              {RATING_LABELS[ratingPreview.rating]}
            </span>
          )}
          {hasErrors && !isOpen && (
            <ExclamationCircleIcon className="h-4 w-4 text-red-500 flex-shrink-0" />
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1 ml-2" onClick={(e) => e.stopPropagation()}>
          {!isFirst && (
            <Button type="button" variant="ghost" size="icon" onClick={onMoveUp} title="Mover arriba" className="h-6 w-6">
              <ChevronUpIcon className="h-4 w-4" />
            </Button>
          )}
          {!isLast && (
            <Button type="button" variant="ghost" size="icon" onClick={onMoveDown} title="Mover abajo" className="h-6 w-6">
              <ChevronDownIcon className="h-4 w-4" />
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon" onClick={onDuplicate} title="Duplicar" className="h-6 w-6 hover:text-orange-600 dark:hover:text-orange-400">
            <DocumentDuplicateIcon className="h-4 w-4" />
          </Button>
          {totalCount > 1 && (
            <Button type="button" variant="ghost" size="icon" onClick={onRemove} title="Eliminar" className="h-6 w-6 hover:text-red-600 dark:hover:text-red-400">
              <TrashIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Body - animated expandable */}
      <div
        ref={bodyRef}
        className={`transition-all duration-300 ease-in-out overflow-hidden ${
          isOpen ? "max-h-[600px] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <div className="p-4 space-y-3 bg-white dark:bg-gray-800">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Nombre * <HelpTooltip text="Nombre del alimento individual. Ej: 'Avena', 'Pechuga de pollo', 'Platano'." /></Label>
              <Input
                type="text"
                {...form.register(`foodItems.${index}.name`)}
                className="h-7 text-sm"
                placeholder="Nombre del alimento"
              />
              {form.formState.errors.foodItems?.[index]?.name && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.foodItems[index]?.name?.message}
                </p>
              )}
            </div>
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Cantidad * <HelpTooltip text="Cantidad consumida del alimento. Usa la unidad que te sea mas practica (gramos, piezas, tazas)." /></Label>
              <Input
                type="number"
                {...form.register(`foodItems.${index}.quantity`, { setValueAs: (v: string) => v === '' || Number.isNaN(Number(v)) ? undefined : Number(v) })}
                min="0"
                step="0.1"
                className="h-7 text-sm"
                placeholder="100"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Unidad * <HelpTooltip text="Unidad de medida: g (gramos), ml (mililitros), oz (onzas), pza (piezas), taza, etc." /></Label>
              <Input
                type="text"
                {...form.register(`foodItems.${index}.unit`)}
                className="h-7 text-sm"
                placeholder="g, ml, oz"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Cal <HelpTooltip text="Calorias totales del alimento. Consulta la etiqueta nutricional o una app de nutricion." /></Label>
              <NativeNumberSelect
                value={form.watch(`foodItems.${index}.calories`) ?? ""}
                onValueChange={(v) => form.setValue(`foodItems.${index}.calories`, Number(v), { shouldDirty: true })}
                min={0}
                max={1500}
                step={10}
                placeholder="cal"
                triggerClassName="h-7 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Prot (g) <HelpTooltip text="Proteina en gramos. Objetivo diario recomendado: 1.6-2.2 g por kg de peso corporal." /></Label>
              <NativeNumberSelect
                value={form.watch(`foodItems.${index}.protein`) ?? ""}
                onValueChange={(v) => form.setValue(`foodItems.${index}.protein`, Number(v), { shouldDirty: true })}
                min={0}
                max={150}
                step={1}
                placeholder="g"
                triggerClassName="h-7 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Carbs (g) <HelpTooltip text="Carbohidratos en gramos. Fuente principal de energia. Rango diario tipico: 200-400 g." /></Label>
              <NativeNumberSelect
                value={form.watch(`foodItems.${index}.carbs`) ?? ""}
                onValueChange={(v) => form.setValue(`foodItems.${index}.carbs`, Number(v), { shouldDirty: true })}
                min={0}
                max={200}
                step={1}
                placeholder="g"
                triggerClassName="h-7 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600 dark:text-gray-400">Grasas (g) <HelpTooltip text="Grasas en gramos. Esenciales para hormonas y absorcion de vitaminas. Rango diario: 50-100 g." /></Label>
              <NativeNumberSelect
                value={form.watch(`foodItems.${index}.fats`) ?? ""}
                onValueChange={(v) => form.setValue(`foodItems.${index}.fats`, Number(v), { shouldDirty: true })}
                min={0}
                max={150}
                step={1}
                placeholder="g"
                triggerClassName="h-7 text-sm"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
