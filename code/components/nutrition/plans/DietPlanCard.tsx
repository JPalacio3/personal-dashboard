"use client"

import { CheckCircleIcon } from "@heroicons/react/24/solid"
import type { DietPlanTemplate } from "@prisma/client"

interface DietPlanCardProps {
  template: DietPlanTemplate
  isActive: boolean
  onSelect: () => void
}

const PLAN_ACCENT: Record<string, string> = {
  BALANCED: "from-sky-50 to-blue-50 dark:from-sky-950/30 dark:to-blue-950/20 border-sky-200 dark:border-sky-900/40",
  KETO: "from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/20 border-violet-200 dark:border-violet-900/40",
  MEDITERRANEAN: "from-cyan-50 to-teal-50 dark:from-cyan-950/30 dark:to-teal-950/20 border-cyan-200 dark:border-cyan-900/40",
  HIGH_PROTEIN: "from-orange-50 to-rose-50 dark:from-orange-950/30 dark:to-rose-950/20 border-orange-200 dark:border-orange-900/40",
  LOW_CARB: "from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/20 border-amber-200 dark:border-amber-900/40",
  VEGAN: "from-emerald-50 to-lime-50 dark:from-emerald-950/30 dark:to-lime-950/20 border-emerald-200 dark:border-emerald-900/40",
  VEGETARIAN: "from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/20 border-green-200 dark:border-green-900/40",
  CUSTOM: "from-gray-50 to-slate-50 dark:from-gray-900/30 dark:to-slate-900/20 border-gray-200 dark:border-gray-700",
}

export default function DietPlanCard({ template, isActive, onSelect }: DietPlanCardProps) {
  const accent = PLAN_ACCENT[template.plan] ?? PLAN_ACCENT.CUSTOM
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex flex-col items-start text-left rounded-xl border bg-gradient-to-br ${accent} p-4 transition-all hover:shadow-md focus:outline-none focus:ring-2 focus:ring-orange-500 ${
        isActive ? "ring-2 ring-orange-500" : ""
      }`}
    >
      {isActive && (
        <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          <CheckCircleIcon className="h-3 w-3" />
          Activo
        </span>
      )}
      <h3 className="text-base font-semibold text-gray-900 dark:text-white">{template.name}</h3>
      <p className="mt-1 line-clamp-2 text-xs text-gray-600 dark:text-gray-400">
        {template.description}
      </p>
      <div className="mt-3 flex w-full gap-1 overflow-hidden rounded-full">
        <div
          className="h-2 bg-orange-500"
          title={`${template.proteinPercent}% proteína`}
          style={{ width: `${template.proteinPercent}%` }}
        />
        <div
          className="h-2 bg-amber-500"
          title={`${template.carbsPercent}% carbohidratos`}
          style={{ width: `${template.carbsPercent}%` }}
        />
        <div
          className="h-2 bg-violet-500"
          title={`${template.fatsPercent}% grasas`}
          style={{ width: `${template.fatsPercent}%` }}
        />
      </div>
      <div className="mt-2 flex w-full justify-between text-[11px] text-gray-600 dark:text-gray-400">
        <span>P {template.proteinPercent}%</span>
        <span>C {template.carbsPercent}%</span>
        <span>G {template.fatsPercent}%</span>
        <span className="font-semibold text-gray-700 dark:text-gray-300">
          {template.dailyCalories} kcal
        </span>
      </div>
    </button>
  )
}
