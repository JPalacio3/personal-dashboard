/**
 * Diet plans library (D3).
 *
 * Two responsibilities:
 *   1. Resolve a `DietPlan` to its macro split (protein/carbs/fats %), reading
 *      from the `DietPlanTemplate` catalog. Falls back to BALANCED if a row
 *      is missing — important during local dev before seeds run.
 *   2. `applyDietPlan(userId, plan)` — flips `User.activeDietPlan` and writes
 *      a fresh `NutritionGoal` for *today* with the plan's macro split,
 *      preserving the user's calorie target if a goal already exists. The
 *      stored goal carries a `dietPlan` snapshot so analytics can reconstruct
 *      what plan was active on a given date.
 */

import type { DietPlan } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"

export interface DietPlanMacros {
  proteinPercent: number
  carbsPercent: number
  fatsPercent: number
  /** Default daily calories when the user has no NutritionGoal yet. */
  defaultCalories: number
}

/** Hard-coded fallback used when the catalog row is missing. */
const FALLBACK_MACROS: Record<DietPlan, DietPlanMacros> = {
  BALANCED: { proteinPercent: 30, carbsPercent: 40, fatsPercent: 30, defaultCalories: 2000 },
  KETO: { proteinPercent: 25, carbsPercent: 5, fatsPercent: 70, defaultCalories: 2000 },
  MEDITERRANEAN: { proteinPercent: 20, carbsPercent: 50, fatsPercent: 30, defaultCalories: 2000 },
  HIGH_PROTEIN: { proteinPercent: 40, carbsPercent: 35, fatsPercent: 25, defaultCalories: 2200 },
  LOW_CARB: { proteinPercent: 35, carbsPercent: 20, fatsPercent: 45, defaultCalories: 2000 },
  VEGAN: { proteinPercent: 20, carbsPercent: 55, fatsPercent: 25, defaultCalories: 2000 },
  VEGETARIAN: { proteinPercent: 22, carbsPercent: 53, fatsPercent: 25, defaultCalories: 2000 },
  CUSTOM: { proteinPercent: 30, carbsPercent: 40, fatsPercent: 30, defaultCalories: 2000 },
}

export async function getPlanMacros(plan: DietPlan): Promise<DietPlanMacros> {
  const row = await prisma.dietPlanTemplate.findUnique({ where: { plan } })
  if (!row) return FALLBACK_MACROS[plan]
  return {
    proteinPercent: row.proteinPercent,
    carbsPercent: row.carbsPercent,
    fatsPercent: row.fatsPercent,
    defaultCalories: row.dailyCalories,
  }
}

export interface NutritionGoalGrams {
  calories: number
  protein: number
  carbs: number
  fats: number
}

/**
 * Convert macro percentages + total calories into grams.
 *   protein/carbs: 4 kcal/g, fats: 9 kcal/g.
 */
export function macrosToGrams(macros: DietPlanMacros, calories: number): NutritionGoalGrams {
  const protein = (calories * (macros.proteinPercent / 100)) / 4
  const carbs = (calories * (macros.carbsPercent / 100)) / 4
  const fats = (calories * (macros.fatsPercent / 100)) / 9
  return {
    calories: Math.round(calories),
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fats: Math.round(fats),
  }
}

/** Returns the start of the day in UTC (matches NutritionGoal.date semantics). */
function startOfDayUtc(date: Date = new Date()): Date {
  const d = new Date(date)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

/**
 * Apply a diet plan to a user. Side effects:
 *   - Updates `User.activeDietPlan`.
 *   - Upserts today's `NutritionGoal` with the plan's macro split, preserving
 *     existing calories if a goal exists, otherwise using the plan default.
 *
 * NutritionGoal has `date @unique` (no userId in the unique). To avoid the
 * `upsert + null userId` Prisma footgun documented in CLAUDE.md, we use
 * `findFirst` + `update` / `create` rather than `upsert`.
 */
export async function applyDietPlan(userId: string, plan: DietPlan): Promise<NutritionGoalGrams> {
  const macros = await getPlanMacros(plan)
  const today = startOfDayUtc()

  return prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { activeDietPlan: plan },
    })

    const existing = await tx.nutritionGoal.findFirst({
      where: { userId, date: today },
    })

    const calories = existing?.calories ?? macros.defaultCalories
    const grams = macrosToGrams(macros, calories)

    if (existing) {
      await tx.nutritionGoal.update({
        where: { id: existing.id },
        data: {
          calories: grams.calories,
          protein: grams.protein,
          carbs: grams.carbs,
          fats: grams.fats,
          dietPlan: plan,
        },
      })
    } else {
      await tx.nutritionGoal.create({
        data: {
          userId,
          date: today,
          calories: grams.calories,
          protein: grams.protein,
          carbs: grams.carbs,
          fats: grams.fats,
          dietPlan: plan,
        },
      })
    }

    return grams
  })
}
