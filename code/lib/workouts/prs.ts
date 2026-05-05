/**
 * Personal Record (PR) detection for 1RM estimates.
 *
 * Called from server actions after a workout is created/updated. Iterates the
 * workout's exercises, picks the best-estimate 1RM per (user, exerciseType),
 * and inserts a OneRmRecord row only when it beats the user's prior best.
 *
 * Also caches the per-Exercise estimate on `Exercise.estimatedOneRm` so charts
 * can read it without recomputing.
 */

import { prisma } from "@/lib/db/prisma"
import {
  bestEstimateFromExerciseRow,
  type OneRmEstimate,
} from "@/lib/workouts/one-rm"

interface ExerciseEntryForPr {
  id: string
  exerciseTypeId: string | null
  weight: number | null
  reps: number
  weightUnit: string
  setDetails?: Array<{ weight: number | null; reps: number }>
}

interface PrResult {
  exerciseId: string
  exerciseTypeId: string
  newRecordId: string | null
  estimate: OneRmEstimate
  isNewPr: boolean
}

/**
 * For each exercise entry: compute its best 1RM estimate, persist it on the
 * Exercise row, and create a OneRmRecord only when the value strictly beats
 * the prior best for that (userId, exerciseTypeId).
 *
 * `achievedAt` is the workout date so historical edits keep chronology.
 *
 * Runs every operation through the optional `tx` (Prisma transaction client)
 * if provided so callers can wrap the workout write + PR detection atomically.
 */
export async function detectAndRecordPRs(
  userId: string,
  exercises: ExerciseEntryForPr[],
  achievedAt: Date,
  tx?: Pick<typeof prisma, "exercise" | "oneRmRecord">
): Promise<PrResult[]> {
  const db = tx ?? prisma
  const results: PrResult[] = []

  // Aggregate: best estimate per exerciseTypeId across this workout
  const bestPerType = new Map<
    string,
    { exerciseId: string; estimate: OneRmEstimate }
  >()

  const exerciseEstimates: Array<{
    exerciseId: string
    estimate: OneRmEstimate | null
  }> = []

  for (const ex of exercises) {
    const est = bestEstimateFromExerciseRow({
      weight: ex.weight,
      reps: ex.reps,
      weightUnit: ex.weightUnit,
      setDetails: ex.setDetails,
    })
    exerciseEstimates.push({ exerciseId: ex.id, estimate: est })

    if (!est || !ex.exerciseTypeId) continue

    const prior = bestPerType.get(ex.exerciseTypeId)
    if (!prior || est.value > prior.estimate.value) {
      bestPerType.set(ex.exerciseTypeId, {
        exerciseId: ex.id,
        estimate: est,
      })
    }
  }

  // Persist denormalized estimate on each Exercise row
  await Promise.all(
    exerciseEstimates.map(({ exerciseId, estimate }) =>
      db.exercise.update({
        where: { id: exerciseId },
        data: { estimatedOneRm: estimate?.value ?? null },
      })
    )
  )

  // For each exercise type that had a candidate, check vs prior best and
  // insert a OneRmRecord if it's a new PR
  for (const [exerciseTypeId, { exerciseId, estimate }] of bestPerType) {
    const priorBest = await db.oneRmRecord.findFirst({
      where: { userId, exerciseTypeId },
      orderBy: { value: "desc" },
      select: { value: true },
    })

    const isNewPr = !priorBest || estimate.value > priorBest.value

    if (isNewPr) {
      const created = await db.oneRmRecord.create({
        data: {
          userId,
          exerciseTypeId,
          value: estimate.value,
          formula: estimate.formula,
          achievedAt,
          sourceExerciseId: exerciseId,
        },
        select: { id: true },
      })
      results.push({
        exerciseId,
        exerciseTypeId,
        newRecordId: created.id,
        estimate,
        isNewPr: true,
      })
    } else {
      results.push({
        exerciseId,
        exerciseTypeId,
        newRecordId: null,
        estimate,
        isNewPr: false,
      })
    }
  }

  return results
}

/**
 * Get 1RM history for a user, optionally filtered by exercise type.
 * Used by the chart and leaderboard.
 */
export async function getOneRmHistory(
  userId: string,
  options: { exerciseTypeId?: string; limit?: number } = {}
) {
  return prisma.oneRmRecord.findMany({
    where: {
      userId,
      ...(options.exerciseTypeId && { exerciseTypeId: options.exerciseTypeId }),
    },
    orderBy: { achievedAt: "asc" },
    take: options.limit,
    include: {
      exerciseType: {
        select: { id: true, name: true, icon: true, color: true },
      },
    },
  })
}

/**
 * Leaderboard: per exercise type, return current 1RM and its % increase since
 * first record. Ordered by % increase desc.
 */
export async function getOneRmLeaderboard(userId: string, limit: number = 10) {
  const records = await prisma.oneRmRecord.findMany({
    where: { userId },
    orderBy: { achievedAt: "asc" },
    include: {
      exerciseType: {
        select: { id: true, name: true, icon: true, color: true },
      },
    },
  })

  const byType = new Map<
    string,
    {
      exerciseTypeId: string
      exerciseTypeName: string
      icon: string | null
      color: string | null
      first: { value: number; achievedAt: Date }
      latest: { value: number; achievedAt: Date }
      count: number
    }
  >()

  for (const r of records) {
    const existing = byType.get(r.exerciseTypeId)
    if (!existing) {
      byType.set(r.exerciseTypeId, {
        exerciseTypeId: r.exerciseTypeId,
        exerciseTypeName: r.exerciseType.name,
        icon: r.exerciseType.icon,
        color: r.exerciseType.color,
        first: { value: r.value, achievedAt: r.achievedAt },
        latest: { value: r.value, achievedAt: r.achievedAt },
        count: 1,
      })
    } else {
      existing.latest = { value: r.value, achievedAt: r.achievedAt }
      existing.count += 1
    }
  }

  const rows = Array.from(byType.values()).map((r) => {
    const incrementPercent =
      r.first.value > 0 ? ((r.latest.value - r.first.value) / r.first.value) * 100 : 0
    return {
      exerciseTypeId: r.exerciseTypeId,
      exerciseTypeName: r.exerciseTypeName,
      icon: r.icon,
      color: r.color,
      currentOneRm: Math.round(r.latest.value * 10) / 10,
      firstOneRm: Math.round(r.first.value * 10) / 10,
      incrementPercent: Math.round(incrementPercent * 10) / 10,
      prCount: r.count,
      latestAchievedAt: r.latest.achievedAt,
    }
  })

  rows.sort((a, b) => b.incrementPercent - a.incrementPercent)
  return rows.slice(0, limit)
}
