/**
 * Fitness ↔ Nutrition sync (D3).
 *
 * Reads workouts logged on a given day and returns the additional calories
 * the user can eat to compensate for the burn. The adjustment is *additive*
 * to the user's NutritionGoal — we don't mutate the goal row.
 *
 * Workouts where `caloriesBurned` is null are conservatively ignored rather
 * than estimated. We don't have heart-rate × duration calorimetry yet; once
 * the gym module exposes a reliable estimator, plug it in here.
 */

import { prisma } from "@/lib/db/prisma"

export interface DailyCaloriesAdjustment {
  /** Workout-derived calorie surplus for the day (kcal, ≥ 0). */
  adjustment: number
  /** Total kcal burned reported by the workouts (raw input). */
  burned: number
  /** How many of the day's workouts contributed; 0 means no adjustment. */
  workoutCount: number
  /** True iff at least one workout had caloriesBurned set. */
  hasData: boolean
}

function dayBounds(date: Date) {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)
  return { start, end }
}

export async function getDailyCaloriesAdjustment(
  userId: string,
  date: Date = new Date(),
): Promise<DailyCaloriesAdjustment> {
  const { start, end } = dayBounds(date)

  const workouts = await prisma.workout.findMany({
    where: {
      userId,
      deletedAt: null,
      date: { gte: start, lt: end },
    },
    select: { caloriesBurned: true },
  })

  let burned = 0
  let counted = 0
  for (const w of workouts) {
    if (typeof w.caloriesBurned === "number" && w.caloriesBurned > 0) {
      burned += w.caloriesBurned
      counted += 1
    }
  }

  return {
    adjustment: Math.round(burned),
    burned: Math.round(burned),
    workoutCount: workouts.length,
    hasData: counted > 0,
  }
}
