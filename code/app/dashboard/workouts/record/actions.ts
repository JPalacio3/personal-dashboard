"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { createAuditLog } from "@/lib/audit/logger"
import { detectAndRecordPRs } from "@/lib/workouts/prs"
import { recomputeStreak } from "@/lib/workouts/streaks"
import { onWorkoutCreated } from "@/lib/achievements/triggers"
import type { UnlockedAchievement } from "@/lib/achievements/types"

const SetSchema = z.object({
  reps: z.number().int().min(1).max(999),
  weight: z.number().min(0).max(2000).nullable().optional(),
})

const ExerciseSchema = z.object({
  exerciseTypeId: z.string().min(1),
  sets: z.array(SetSchema).min(1),
  notes: z.string().max(500).optional(),
})

const FinishLivePayload = z.object({
  name: z.string().min(1).max(120),
  startedAtMs: z.number().int().positive(),
  durationSeconds: z.number().int().min(0).max(86400),
  weightUnit: z.enum(["kg", "lbs"]).default("kg"),
  exercises: z.array(ExerciseSchema).min(1),
  notes: z.string().max(2000).optional(),
})

export type FinishLiveInput = z.infer<typeof FinishLivePayload>

export interface FinishLiveResult {
  success: boolean
  workoutId?: string
  unlockedAchievements?: UnlockedAchievement[]
  error?: string
}

export async function finishLiveWorkout(input: FinishLiveInput): Promise<FinishLiveResult> {
  try {
    const user = await requireAuth()
    const data = FinishLivePayload.parse(input)

    const workout = await prisma.$transaction(async (tx) => {
      return tx.workout.create({
        data: {
          userId: user.id,
          name: data.name,
          type: "GYM",
          date: new Date(data.startedAtMs),
          duration: Math.round(data.durationSeconds / 60),
          notes: data.notes,
          exercises: {
            create: data.exercises.map((ex) => {
              // Sets that have a weight specified collapse into one Exercise
              // row (sets/reps/weight = aggregate). Per-set detail is kept in
              // exerciseSets for accurate PRs.
              const weights = ex.sets.map((s) => s.weight ?? 0)
              const reps = ex.sets.map((s) => s.reps)
              const heaviest = Math.max(...weights, 0)
              const avgReps = Math.round(reps.reduce((a, b) => a + b, 0) / reps.length)

              return {
                exerciseTypeId: ex.exerciseTypeId,
                sets: ex.sets.length,
                reps: avgReps,
                weight: heaviest > 0 ? heaviest : null,
                weightUnit: data.weightUnit,
                notes: ex.notes,
                exerciseSets: {
                  create: ex.sets.map((s, idx) => ({
                    setNumber: idx + 1,
                    reps: s.reps,
                    weight: s.weight ?? null,
                    completed: true,
                  })),
                },
              }
            }),
          },
        },
        include: {
          exercises: { include: { exerciseSets: true } },
        },
      })
    })

    // PR detection across the workout's exercises (mirrors createWorkout)
    const prResults = await detectAndRecordPRs(
      user.id,
      workout.exercises.map((e) => ({
        id: e.id,
        exerciseTypeId: e.exerciseTypeId,
        weight: e.weight,
        reps: e.reps,
        weightUnit: e.weightUnit,
        setDetails: e.exerciseSets.map((s) => ({ weight: s.weight, reps: s.reps })),
      })),
      workout.date
    )

    await recomputeStreak(user.id)

    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_LIVE_FINISHED",
      metadata: {
        workoutId: workout.id,
        durationSeconds: data.durationSeconds,
        exerciseCount: data.exercises.length,
        newPrs: prResults.filter((r) => r.isNewPr).length,
      },
    })

    const unlockedAchievements = await onWorkoutCreated(user.id)

    revalidatePath("/dashboard/workouts")
    revalidatePath("/dashboard/achievements")

    return { success: true, workoutId: workout.id, unlockedAchievements }
  } catch (error) {
    console.error("finishLiveWorkout error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error guardando el entrenamiento",
    }
  }
}

export async function logLiveWorkoutStarted(): Promise<void> {
  try {
    const user = await requireAuth()
    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_LIVE_STARTED",
    })
  } catch (err) {
    console.error("logLiveWorkoutStarted error:", err)
  }
}
