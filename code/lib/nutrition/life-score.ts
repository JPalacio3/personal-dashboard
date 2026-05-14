/**
 * Weekly life score (D3) — a 0..100 health score inspired by Lifesum.
 *
 * Composition (weights from the plan):
 *   30% food ratings   — average score (0..100) across the week's FoodItems
 *   25% macro adherence — how close daily totals were to the active goal
 *   15% water adherence — % of WaterGoal hit on average
 *   15% meal consistency — % of days with ≥3 meals logged
 *   15% workout days   — % of days (of 7) with at least one workout
 *
 * The breakdown is persisted into `LifeScore.breakdown` so the UI can show
 * which dimension dragged the score down. We round each dimension to an
 * integer (0..100) before composing — keeps the math interpretable.
 *
 * Weeks are ISO weeks anchored at Monday 00:00 UTC. `weekStart` always falls
 * on a Monday and is unique per (user, weekStart).
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"

export interface LifeScoreBreakdown {
  foodRatings: number // 0..100
  macroAdherence: number // 0..100
  waterAdherence: number // 0..100
  mealConsistency: number // 0..100
  workoutDays: number // 0..100
  // Source metrics for transparency.
  meta: {
    foodItemCount: number
    daysWithMeals: number
    daysWithGoal: number
    avgWaterMl: number
    waterGoalMl: number | null
    workoutDaysCount: number // raw 0..7
    daysWith3Plus: number // raw 0..7
  }
}

export interface WeeklyLifeScore {
  weekStart: Date
  weekEnd: Date
  score: number // 0..100
  breakdown: LifeScoreBreakdown
}

export const LIFE_SCORE_WEIGHTS = {
  foodRatings: 0.30,
  macroAdherence: 0.25,
  waterAdherence: 0.15,
  mealConsistency: 0.15,
  workoutDays: 0.15,
} as const

/** ISO week start (Monday) in UTC. */
export function isoWeekStart(date: Date = new Date()): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  // getUTCDay: 0=Sun..6=Sat. Shift to Monday-based: 0=Mon..6=Sun.
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

/**
 * Macro adherence for a single day. Rewards being within 10% of every macro
 * target (calories, protein, carbs, fats) and penalises deviation linearly
 * up to 50% off (after which it floors at 0).
 */
function dailyMacroAdherence(
  actual: { calories: number; protein: number; carbs: number; fats: number },
  goal: { calories: number; protein: number; carbs: number; fats: number },
): number {
  const dims: Array<keyof typeof actual> = ["calories", "protein", "carbs", "fats"]
  let sum = 0
  let counted = 0
  for (const dim of dims) {
    const target = goal[dim]
    if (!target || target <= 0) continue
    const got = actual[dim] ?? 0
    const ratio = got / target
    // 1.0 = perfect. <1 deficit, >1 surplus. Penalty kicks in past ±10%.
    const dev = Math.abs(ratio - 1)
    const score = dev <= 0.1 ? 1 : clamp01(1 - (dev - 0.1) / 0.4)
    sum += score
    counted += 1
  }
  if (counted === 0) return 0
  return sum / counted
}

/**
 * Compute (and persist) the weekly life score for a user.
 *
 * `persist=false` is used by the UI for previewing the *current* week without
 * cluttering history. Past weeks are always persisted on first read.
 */
export async function computeWeeklyScore(
  userId: string,
  weekStart: Date = isoWeekStart(),
  options: { persist?: boolean } = {},
): Promise<WeeklyLifeScore> {
  const start = isoWeekStart(weekStart)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 7)

  // 1) Pull all signals in parallel.
  const [meals, waterIntakes, waterGoal, workouts] = await Promise.all([
    prisma.meal.findMany({
      where: { userId, date: { gte: start, lt: end } },
      include: {
        foodItems: {
          select: {
            calories: true,
            protein: true,
            carbs: true,
            fats: true,
            ratingScore: true,
          },
        },
      },
    }),
    prisma.waterIntake.findMany({
      where: { userId, date: { gte: start, lt: end } },
      select: { amountMl: true, date: true },
    }),
    prisma.waterGoal.findUnique({ where: { userId } }),
    prisma.workout.findMany({
      where: { userId, deletedAt: null, date: { gte: start, lt: end } },
      select: { date: true },
    }),
  ])

  // For macro adherence we need per-day NutritionGoal. We pull goals in the
  // window plus the most recent prior goal (acts as default for days that
  // had no explicit goal).
  const goalsInWeek = await prisma.nutritionGoal.findMany({
    where: { userId, date: { gte: start, lt: end }, deletedAt: null },
    orderBy: { date: "asc" },
  })
  const priorGoal = await prisma.nutritionGoal.findFirst({
    where: { userId, date: { lt: start }, deletedAt: null },
    orderBy: { date: "desc" },
  })

  // 2) Aggregate per-day metrics.
  const dayKeys: string[] = []
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(start)
    d.setUTCDate(d.getUTCDate() + i)
    dayKeys.push(d.toISOString().slice(0, 10))
  }

  const dailyMeals = new Map<string, { calories: number; protein: number; carbs: number; fats: number; mealCount: number; ratings: number[] }>()
  for (const k of dayKeys) {
    dailyMeals.set(k, { calories: 0, protein: 0, carbs: 0, fats: 0, mealCount: 0, ratings: [] })
  }

  for (const meal of meals) {
    const k = meal.date.toISOString().slice(0, 10)
    const bucket = dailyMeals.get(k)
    if (!bucket) continue
    bucket.mealCount += 1
    for (const item of meal.foodItems) {
      bucket.calories += item.calories ?? 0
      bucket.protein += item.protein ?? 0
      bucket.carbs += item.carbs ?? 0
      bucket.fats += item.fats ?? 0
      if (item.ratingScore != null) bucket.ratings.push(item.ratingScore)
    }
  }

  const dailyWater = new Map<string, number>()
  for (const k of dayKeys) dailyWater.set(k, 0)
  for (const wi of waterIntakes) {
    const k = wi.date.toISOString().slice(0, 10)
    dailyWater.set(k, (dailyWater.get(k) ?? 0) + wi.amountMl)
  }

  const dailyWorkout = new Set<string>()
  for (const w of workouts) {
    dailyWorkout.add(w.date.toISOString().slice(0, 10))
  }

  // 3) Compute each weighted dimension.
  // 3a) Food ratings — average rating score across items that have one.
  let allRatings: number[] = []
  for (const bucket of dailyMeals.values()) allRatings = allRatings.concat(bucket.ratings)
  const foodRatings = allRatings.length === 0
    ? 0
    : Math.round(allRatings.reduce((a, b) => a + b, 0) / allRatings.length)

  // 3b) Macro adherence — average of daily adherences for days that had a
  // goal *and* meals logged.
  const goalsByDay = new Map<string, typeof goalsInWeek[number]>()
  for (const g of goalsInWeek) goalsByDay.set(g.date.toISOString().slice(0, 10), g)
  let adherenceSum = 0
  let adherenceCount = 0
  for (const k of dayKeys) {
    const goal = goalsByDay.get(k) ?? priorGoal
    const meals = dailyMeals.get(k)
    if (!goal || !meals || meals.mealCount === 0) continue
    adherenceSum += dailyMacroAdherence(meals, goal)
    adherenceCount += 1
  }
  const macroAdherence = adherenceCount === 0 ? 0 : Math.round((adherenceSum / adherenceCount) * 100)

  // 3c) Water adherence — % of daily goal met, averaged across the week. If
  // no WaterGoal is set this dimension is neutralized to 0 (no signal).
  let waterAdherence = 0
  let avgWaterMl = 0
  if (waterGoal && waterGoal.dailyGoalMl > 0) {
    let dailyHits = 0
    for (const k of dayKeys) {
      const ml = dailyWater.get(k) ?? 0
      avgWaterMl += ml
      dailyHits += clamp01(ml / waterGoal.dailyGoalMl)
    }
    avgWaterMl = Math.round(avgWaterMl / 7)
    waterAdherence = Math.round((dailyHits / 7) * 100)
  }

  // 3d) Meal consistency — % of days with ≥3 meals logged.
  let daysWith3Plus = 0
  let daysWithMeals = 0
  for (const bucket of dailyMeals.values()) {
    if (bucket.mealCount >= 3) daysWith3Plus += 1
    if (bucket.mealCount >= 1) daysWithMeals += 1
  }
  const mealConsistency = Math.round((daysWith3Plus / 7) * 100)

  // 3e) Workout days — % of days (of 7) with at least one workout.
  const workoutDaysPct = Math.round((dailyWorkout.size / 7) * 100)

  const breakdown: LifeScoreBreakdown = {
    foodRatings,
    macroAdherence,
    waterAdherence,
    mealConsistency,
    workoutDays: workoutDaysPct,
    meta: {
      foodItemCount: allRatings.length,
      daysWithMeals,
      daysWithGoal: adherenceCount,
      avgWaterMl,
      waterGoalMl: waterGoal?.dailyGoalMl ?? null,
      workoutDaysCount: dailyWorkout.size,
      daysWith3Plus,
    },
  }

  const score = Math.round(
    foodRatings * LIFE_SCORE_WEIGHTS.foodRatings
    + macroAdherence * LIFE_SCORE_WEIGHTS.macroAdherence
    + waterAdherence * LIFE_SCORE_WEIGHTS.waterAdherence
    + mealConsistency * LIFE_SCORE_WEIGHTS.mealConsistency
    + workoutDaysPct * LIFE_SCORE_WEIGHTS.workoutDays,
  )

  // 4) Persist (only past weeks by default; current week is recomputed live).
  const isCurrentWeek = start.getTime() === isoWeekStart().getTime()
  const shouldPersist = options.persist ?? !isCurrentWeek
  if (shouldPersist) {
    await prisma.lifeScore.upsert({
      where: { userId_weekStart: { userId, weekStart: start } },
      create: {
        userId,
        weekStart: start,
        score,
        breakdown: breakdown as unknown as Prisma.InputJsonValue,
      },
      update: {
        score,
        breakdown: breakdown as unknown as Prisma.InputJsonValue,
      },
    })
  }

  return {
    weekStart: start,
    weekEnd: end,
    score,
    breakdown,
  }
}

/**
 * Returns the last `weeks` weekly scores (most recent last). Backfills any
 * missing weeks by computing them from raw data; the live current week is
 * never persisted.
 */
export async function getLifeScoreHistory(
  userId: string,
  weeks = 12,
): Promise<WeeklyLifeScore[]> {
  const today = new Date()
  const result: WeeklyLifeScore[] = []
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const start = isoWeekStart(today)
    start.setUTCDate(start.getUTCDate() - i * 7)
    const computed = await computeWeeklyScore(userId, start)
    result.push(computed)
  }
  return result
}
