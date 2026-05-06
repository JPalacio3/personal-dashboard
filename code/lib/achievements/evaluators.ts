/**
 * Per-`Threshold.kind` evaluators. Each one queries the relevant tables and
 * returns whether the achievement is unlocked + a 0..1 progress value used to
 * render progress bars on the locked grid.
 *
 * Evaluators must be cheap — they run on every relevant create/update.
 * Heavy queries should denormalize into a summary table first.
 */

import { prisma } from "@/lib/db/prisma"
import type { EvaluationResult, Threshold } from "./types"

type WorkoutType = "GYM" | "RUNNING" | "CYCLING" | "SWIMMING"

function clampProgress(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0
  if (n > 1) return 1
  return n
}

const LBS_TO_KG = 0.453592
const KM_PER_M = 0.001

async function evalWorkoutCount(userId: string, count: number): Promise<EvaluationResult> {
  const total = await prisma.workout.count({ where: { userId, deletedAt: null } })
  return {
    unlocked: total >= count,
    progress: clampProgress(total / count),
    metadata: { total },
  }
}

async function evalGymWorkoutCount(userId: string, count: number): Promise<EvaluationResult> {
  const total = await prisma.workout.count({
    where: { userId, deletedAt: null, type: "GYM" },
  })
  return {
    unlocked: total >= count,
    progress: clampProgress(total / count),
    metadata: { total },
  }
}

async function evalCardioWorkoutCount(
  userId: string,
  count: number,
  cardioType?: "RUNNING" | "CYCLING" | "SWIMMING"
): Promise<EvaluationResult> {
  const where: { userId: string; deletedAt: null; type: WorkoutType | { in: WorkoutType[] } } = {
    userId,
    deletedAt: null,
    type: cardioType ?? { in: ["RUNNING", "CYCLING", "SWIMMING"] },
  }
  const total = await prisma.workout.count({ where })
  return {
    unlocked: total >= count,
    progress: clampProgress(total / count),
    metadata: { total, cardioType: cardioType ?? "ANY" },
  }
}

async function evalStreakDays(userId: string, days: number): Promise<EvaluationResult> {
  const streak = await prisma.workoutStreak.findUnique({
    where: { userId },
    select: { currentStreak: true, longestStreak: true },
  })
  const longest = streak?.longestStreak ?? 0
  return {
    unlocked: longest >= days,
    progress: clampProgress(longest / days),
    metadata: { longest, current: streak?.currentStreak ?? 0 },
  }
}

async function evalOneRmValue(
  userId: string,
  exerciseSlug: string,
  weightKg: number
): Promise<EvaluationResult> {
  // Find the slug in the catalog (system or user-owned). If the slug doesn't
  // exist yet (e.g. user hasn't categorized any exercise as "bench"), the
  // achievement stays at progress 0.
  const catalogItem = await prisma.catalogItem.findFirst({
    where: {
      catalogType: "exercise_category",
      slug: exerciseSlug,
      OR: [{ isSystem: true }, { userId }],
    },
    select: { id: true },
  })
  if (!catalogItem) {
    return { unlocked: false, progress: 0 }
  }

  const best = await prisma.oneRmRecord.findFirst({
    where: { userId, exerciseTypeId: catalogItem.id },
    orderBy: { value: "desc" },
    select: { value: true },
  })
  const value = best?.value ?? 0
  return {
    unlocked: value >= weightKg,
    progress: clampProgress(value / weightKg),
    metadata: { bestValueKg: Math.round(value), exerciseSlug },
  }
}

async function evalCardioTotalDistance(
  userId: string,
  distanceKm: number,
  cardioType?: "RUNNING" | "CYCLING" | "SWIMMING"
): Promise<EvaluationResult> {
  const sessions = await prisma.cardioSession.findMany({
    where: {
      deletedAt: null,
      workout: {
        userId,
        deletedAt: null,
        type: cardioType ?? { in: ["RUNNING", "CYCLING", "SWIMMING"] },
      },
    },
    select: { distance: true, distanceUnit: true },
  })
  const totalKm = sessions.reduce((acc, s) => {
    if (s.distance === null || s.distance === undefined) return acc
    return acc + (s.distanceUnit === "m" ? s.distance * KM_PER_M : s.distance)
  }, 0)
  return {
    unlocked: totalKm >= distanceKm,
    progress: clampProgress(totalKm / distanceKm),
    metadata: { totalKm: Math.round(totalKm * 10) / 10, cardioType: cardioType ?? "ANY" },
  }
}

async function evalCardioSingleDistance(
  userId: string,
  distanceKm: number,
  cardioType?: "RUNNING" | "CYCLING" | "SWIMMING"
): Promise<EvaluationResult> {
  const session = await prisma.cardioSession.findFirst({
    where: {
      deletedAt: null,
      workout: {
        userId,
        deletedAt: null,
        type: cardioType ?? { in: ["RUNNING", "CYCLING", "SWIMMING"] },
      },
    },
    orderBy: { distance: "desc" },
    select: { distance: true, distanceUnit: true, workoutId: true },
  })
  if (!session || session.distance === null || session.distance === undefined) {
    return { unlocked: false, progress: 0 }
  }
  const km = session.distanceUnit === "m" ? session.distance * KM_PER_M : session.distance
  return {
    unlocked: km >= distanceKm,
    progress: clampProgress(km / distanceKm),
    metadata: { peakKm: Math.round(km * 10) / 10, workoutId: session.workoutId },
  }
}

async function evalCardioBestPace(
  userId: string,
  secondsPerKm: number
): Promise<EvaluationResult> {
  // Pace is stored in min/km (Float). Lower = faster. Achievement unlocks
  // when the user has a session whose pace beats the threshold.
  const targetMinPerKm = secondsPerKm / 60
  const session = await prisma.cardioSession.findFirst({
    where: {
      deletedAt: null,
      pace: { not: null },
      workout: { userId, deletedAt: null, type: "RUNNING" },
    },
    orderBy: { pace: "asc" },
    select: { pace: true, workoutId: true },
  })
  if (!session?.pace) {
    return { unlocked: false, progress: 0 }
  }
  // Progress = how close are we to the threshold (capped). Use a soft scale:
  // 1.0 when pace <= target; ramp linearly from 2× target down to target.
  const ratio = (2 * targetMinPerKm - session.pace) / targetMinPerKm
  return {
    unlocked: session.pace <= targetMinPerKm,
    progress: clampProgress(ratio),
    metadata: {
      bestPaceMinPerKm: Math.round(session.pace * 100) / 100,
      workoutId: session.workoutId,
    },
  }
}

async function evalMealCount(userId: string, count: number): Promise<EvaluationResult> {
  const total = await prisma.meal.count({ where: { userId, deletedAt: null } })
  return {
    unlocked: total >= count,
    progress: clampProgress(total / count),
    metadata: { total },
  }
}

async function evalNutritionStreak(userId: string, days: number): Promise<EvaluationResult> {
  // Count consecutive days (looking backward from today) that have at least
  // one meal. Cheap enough — we only fetch the last `days * 2` to bound it.
  const cutoff = new Date(Date.now() - days * 2 * 86400000)
  const meals = await prisma.meal.findMany({
    where: { userId, deletedAt: null, date: { gte: cutoff } },
    select: { date: true },
    orderBy: { date: "desc" },
  })
  const dayKeys = new Set(meals.map((m) => m.date.toISOString().slice(0, 10)))
  const today = new Date()
  let streak = 0
  for (let i = 0; i < days * 2; i++) {
    const d = new Date(today.getTime() - i * 86400000)
    const k = d.toISOString().slice(0, 10)
    if (dayKeys.has(k)) {
      streak += 1
    } else if (i > 0) {
      break
    }
  }
  return {
    unlocked: streak >= days,
    progress: clampProgress(streak / days),
    metadata: { streak },
  }
}

async function evalFamilyEventCount(userId: string, count: number): Promise<EvaluationResult> {
  const total = await prisma.event.count({ where: { userId, deletedAt: null } })
  return {
    unlocked: total >= count,
    progress: clampProgress(total / count),
    metadata: { total },
  }
}

async function evalBudgetHitStreak(userId: string, periods: number): Promise<EvaluationResult> {
  // Approximate: how many distinct active budgets the user currently has.
  // Period-by-period evaluation requires denormalized budget periods which
  // don't exist yet — leave as a stub that grades partial progress on count.
  const total = await prisma.budget.count({ where: { userId } })
  return {
    unlocked: false,
    progress: clampProgress(total / Math.max(periods, 1)),
    metadata: { activeBudgets: total },
  }
}

// LBS_TO_KG kept exported for future evaluators that touch raw exercise rows.
void LBS_TO_KG

/**
 * Dispatch table. Adding a new threshold kind = adding a case here.
 */
export async function runEvaluator(
  userId: string,
  threshold: Threshold
): Promise<EvaluationResult> {
  switch (threshold.kind) {
    case "WORKOUT_COUNT":
      return evalWorkoutCount(userId, threshold.count)
    case "GYM_WORKOUT_COUNT":
      return evalGymWorkoutCount(userId, threshold.count)
    case "CARDIO_WORKOUT_COUNT":
      return evalCardioWorkoutCount(userId, threshold.count, threshold.cardioType)
    case "STREAK_DAYS":
      return evalStreakDays(userId, threshold.days)
    case "ONE_RM_VALUE":
      return evalOneRmValue(userId, threshold.exerciseSlug, threshold.weightKg)
    case "CARDIO_TOTAL_DISTANCE":
      return evalCardioTotalDistance(userId, threshold.distanceKm, threshold.cardioType)
    case "CARDIO_SINGLE_DISTANCE":
      return evalCardioSingleDistance(userId, threshold.distanceKm, threshold.cardioType)
    case "CARDIO_BEST_PACE":
      return evalCardioBestPace(userId, threshold.secondsPerKm)
    case "MEAL_COUNT":
      return evalMealCount(userId, threshold.count)
    case "NUTRITION_STREAK":
      return evalNutritionStreak(userId, threshold.days)
    case "FAMILY_EVENT_COUNT":
      return evalFamilyEventCount(userId, threshold.count)
    case "BUDGET_HIT_STREAK":
      return evalBudgetHitStreak(userId, threshold.periods)
  }
}
