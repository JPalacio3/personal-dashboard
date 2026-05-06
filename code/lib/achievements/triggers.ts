/**
 * Module-level triggers. Server actions call these instead of evaluating
 * directly so audit logging and error handling stay consistent.
 */

import { createAuditLog } from "@/lib/audit/logger"
import { evaluateAchievements } from "./engine"
import type { AchievementTrigger, UnlockedAchievement } from "./types"

async function fire(
  userId: string,
  trigger: AchievementTrigger
): Promise<UnlockedAchievement[]> {
  let unlocked: UnlockedAchievement[] = []
  try {
    unlocked = await evaluateAchievements(userId, trigger)
  } catch (err) {
    // Never fail the parent action because of a broken evaluator.
    console.error("Achievement evaluation failed:", err)
    return []
  }

  for (const a of unlocked) {
    await createAuditLog({
      userId,
      action: "ACHIEVEMENT_UNLOCKED",
      metadata: { achievementId: a.id, code: a.code, category: a.category },
    })
  }

  return unlocked
}

export function onWorkoutCreated(userId: string) {
  return fire(userId, "WORKOUT_CREATED")
}

export function onCardioCreated(userId: string) {
  return fire(userId, "CARDIO_CREATED")
}

export function onMealCreated(userId: string) {
  return fire(userId, "MEAL_CREATED")
}

export function onTransactionCreated(userId: string) {
  return fire(userId, "TRANSACTION_CREATED")
}

export function onEventCreated(userId: string) {
  return fire(userId, "EVENT_CREATED")
}

export function onManualEvaluation(userId: string) {
  return fire(userId, "MANUAL")
}
