/**
 * Achievement evaluation entry point.
 *
 * Server actions call `evaluateAchievements(userId, trigger)` after creating
 * or updating something relevant (workout, meal, etc). The engine:
 *
 *   1. Pulls all active achievements in categories relevant to the trigger.
 *   2. Filters out the ones the user already unlocked.
 *   3. Runs each remaining evaluator.
 *   4. Persists newly-unlocked rows in `UserAchievement` (notified=false so
 *      the client can toast them on the next poll).
 *   5. Updates `progress` on still-locked rows so the grid can render bars.
 *   6. Returns the unlocked rows (plus catalog metadata) for the caller to
 *      pass to the toast provider.
 */

import { prisma } from "@/lib/db/prisma"
import { Prisma, type AchievementCategory } from "@prisma/client"
import { runEvaluator } from "./evaluators"
import type { AchievementTrigger, Threshold, UnlockedAchievement } from "./types"

/**
 * Categories worth re-evaluating when a given trigger fires. Keeping this
 * narrow avoids running every nutrition evaluator on every workout create.
 */
const CATEGORIES_BY_TRIGGER: Record<AchievementTrigger, AchievementCategory[]> = {
  WORKOUT_CREATED: ["GYM_VOLUME", "GYM_STREAK", "GYM_PR", "CARDIO_DISTANCE", "CARDIO_PACE", "GENERAL"],
  CARDIO_CREATED: ["CARDIO_DISTANCE", "CARDIO_PACE", "GYM_STREAK", "GENERAL"],
  MEAL_CREATED: ["NUTRITION_STREAK", "NUTRITION_GOAL_HIT", "GENERAL"],
  TRANSACTION_CREATED: ["FINANCE_BUDGET_HIT", "GENERAL"],
  EVENT_CREATED: ["FAMILY_EVENT_HOST", "GENERAL"],
  MANUAL: [
    "GYM_VOLUME",
    "GYM_STREAK",
    "GYM_PR",
    "CARDIO_DISTANCE",
    "CARDIO_PACE",
    "NUTRITION_STREAK",
    "NUTRITION_GOAL_HIT",
    "FINANCE_BUDGET_HIT",
    "FAMILY_EVENT_HOST",
    "GENERAL",
  ],
}

function isThreshold(value: unknown): value is Threshold {
  if (!value || typeof value !== "object") return false
  return typeof (value as Record<string, unknown>).kind === "string"
}

export async function evaluateAchievements(
  userId: string,
  trigger: AchievementTrigger
): Promise<UnlockedAchievement[]> {
  const categories = CATEGORIES_BY_TRIGGER[trigger]
  if (!categories || categories.length === 0) return []

  const candidates = await prisma.achievement.findMany({
    where: { isActive: true, category: { in: categories } },
    select: { id: true, code: true, name: true, description: true, icon: true, category: true, threshold: true },
  })

  if (candidates.length === 0) return []

  // Existing unlocks (so we skip already-unlocked ones for unlock detection
  // but still update progress for the still-locked ones).
  const existing = await prisma.userAchievement.findMany({
    where: { userId, achievementId: { in: candidates.map((c) => c.id) } },
    select: { achievementId: true, unlockedAt: true, progress: true },
  })
  const unlockedSet = new Set(existing.filter((e) => e.progress >= 1).map((e) => e.achievementId))

  const newlyUnlocked: UnlockedAchievement[] = []
  const progressUpdates: Array<{ achievementId: string; progress: number }> = []

  for (const c of candidates) {
    if (!isThreshold(c.threshold)) continue
    let result
    try {
      result = await runEvaluator(userId, c.threshold)
    } catch (err) {
      console.error(`Evaluator failed for achievement ${c.code}:`, err)
      continue
    }

    if (result.unlocked && !unlockedSet.has(c.id)) {
      // Insert with notified=false so the client toast picks it up. If the
      // row already exists (partial progress), upgrade it via update.
      await prisma.userAchievement.upsert({
        where: { userId_achievementId: { userId, achievementId: c.id } },
        create: {
          userId,
          achievementId: c.id,
          progress: 1,
          notified: false,
          metadata: result.metadata
            ? (result.metadata as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
        update: {
          progress: 1,
          unlockedAt: new Date(),
          notified: false,
          metadata: result.metadata
            ? (result.metadata as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      })
      newlyUnlocked.push({
        id: c.id,
        code: c.code,
        name: c.name,
        description: c.description,
        icon: c.icon,
        category: c.category,
      })
    } else if (!result.unlocked) {
      progressUpdates.push({ achievementId: c.id, progress: result.progress })
    }
  }

  // Persist progress for locked achievements (avoid one query per row).
  for (const p of progressUpdates) {
    await prisma.userAchievement.upsert({
      where: { userId_achievementId: { userId, achievementId: p.achievementId } },
      create: {
        userId,
        achievementId: p.achievementId,
        progress: p.progress,
        notified: true, // not unlocked → no toast
      },
      update: { progress: p.progress },
    })
  }

  return newlyUnlocked
}

/**
 * Mark all pending unlocks as notified and return them. Called by the client
 * after rendering toasts.
 */
export async function consumePendingUnlocks(userId: string): Promise<UnlockedAchievement[]> {
  const pending = await prisma.userAchievement.findMany({
    where: { userId, notified: false, progress: { gte: 1 } },
    include: {
      achievement: {
        select: { id: true, code: true, name: true, description: true, icon: true, category: true },
      },
    },
    orderBy: { unlockedAt: "asc" },
  })

  if (pending.length === 0) return []

  await prisma.userAchievement.updateMany({
    where: { userId, notified: false, progress: { gte: 1 } },
    data: { notified: true },
  })

  return pending.map((p) => ({
    id: p.achievement.id,
    code: p.achievement.code,
    name: p.achievement.name,
    description: p.achievement.description,
    icon: p.achievement.icon,
    category: p.achievement.category,
  }))
}
