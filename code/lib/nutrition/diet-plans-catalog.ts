import type { DietPlan } from "@prisma/client"

export interface DietPlanCatalogItem {
  plan: DietPlan
  name: string
  description: string
  icon: string
  macros: { proteinPct: number; carbsPct: number; fatPct: number }
  /** Delta absoluto sobre el TDEE (kcal). 0 = mantenimiento. */
  calorieAdjustment: number
}

export const DIET_PLANS_CATALOG: DietPlanCatalogItem[] = [
  {
    plan: "BALANCED",
    name: "Balanced",
    description: "Distribución equilibrada de macros para mantenimiento.",
    icon: "🥗",
    macros: { proteinPct: 25, carbsPct: 50, fatPct: 25 },
    calorieAdjustment: 0,
  },
  {
    plan: "KETO",
    name: "Keto",
    description: "Bajo en carbohidratos, alto en grasas para cetosis.",
    icon: "🥑",
    macros: { proteinPct: 25, carbsPct: 5, fatPct: 70 },
    calorieAdjustment: 0,
  },
  {
    plan: "MEDITERRANEAN",
    name: "Mediterranean",
    description: "Granos enteros, pescado, aceite de oliva.",
    icon: "🐟",
    macros: { proteinPct: 20, carbsPct: 50, fatPct: 30 },
    calorieAdjustment: 0,
  },
  {
    plan: "HIGH_PROTEIN",
    name: "High Protein",
    description: "Proteína elevada para recomposición o cutting.",
    icon: "🍗",
    macros: { proteinPct: 40, carbsPct: 35, fatPct: 25 },
    calorieAdjustment: 0,
  },
  {
    plan: "LOW_CARB",
    name: "Low Carb",
    description: "Reducción moderada de carbohidratos.",
    icon: "🥦",
    macros: { proteinPct: 30, carbsPct: 20, fatPct: 50 },
    calorieAdjustment: 0,
  },
  {
    plan: "VEGAN",
    name: "Vegan",
    description: "100% vegetal, balanceado en macros vegetales.",
    icon: "🌱",
    macros: { proteinPct: 20, carbsPct: 55, fatPct: 25 },
    calorieAdjustment: 0,
  },
  {
    plan: "VEGETARIAN",
    name: "Vegetarian",
    description: "Sin carne, con lácteos y huevos.",
    icon: "🥚",
    macros: { proteinPct: 22, carbsPct: 53, fatPct: 25 },
    calorieAdjustment: 0,
  },
]
