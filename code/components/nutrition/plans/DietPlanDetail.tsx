"use client"

import type { DietPlanTemplate } from "@prisma/client"

interface SampleMeal {
  mealType: string
  name: string
  items: string[]
}

const MEAL_TYPE_LABELS: Record<string, string> = {
  BREAKFAST: "Desayuno",
  LUNCH: "Almuerzo",
  DINNER: "Cena",
  SNACK: "Snack",
}

export default function DietPlanDetail({ template }: { template: DietPlanTemplate }) {
  const sampleMeals = (template.sampleMeals ?? []) as unknown as SampleMeal[]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        <Stat label="Calorías base" value={`${template.dailyCalories}`} suffix="kcal" />
        <Stat label="Proteína" value={`${template.proteinPercent}%`} accent="text-orange-600 dark:text-orange-400" />
        <Stat label="Carbohidratos" value={`${template.carbsPercent}%`} accent="text-amber-600 dark:text-amber-400" />
        <Stat label="Grasas" value={`${template.fatsPercent}%`} accent="text-violet-600 dark:text-violet-400" />
      </div>

      {sampleMeals.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-2">
            Comidas de ejemplo
          </h3>
          <div className="space-y-2">
            {sampleMeals.map((meal, idx) => (
              <div
                key={idx}
                className="rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {MEAL_TYPE_LABELS[meal.mealType] ?? meal.mealType}
                  </span>
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    {meal.name}
                  </span>
                </div>
                <ul className="mt-2 flex flex-wrap gap-1">
                  {meal.items.map((item, i) => (
                    <li
                      key={i}
                      className="text-[11px] rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-gray-600 dark:text-gray-400"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
        Aplicar este plan ajusta tu meta de hoy según los porcentajes; mantenemos las calorías
        que ya tenías o usamos {template.dailyCalories} kcal si no había meta. Tu plan activo
        queda guardado para cálculos del Life Score.
      </p>
    </div>
  )
}

function Stat({
  label,
  value,
  suffix,
  accent,
}: {
  label: string
  value: string
  suffix?: string
  accent?: string
}) {
  return (
    <div className="rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-2 text-center">
      <p className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</p>
      <p className={`text-base font-bold ${accent ?? "text-gray-900 dark:text-white"} tabular-nums`}>
        {value}
        {suffix && <span className="ml-0.5 text-[10px] font-normal text-gray-500">{suffix}</span>}
      </p>
    </div>
  )
}
