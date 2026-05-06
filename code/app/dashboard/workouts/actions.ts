"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { WorkoutWithExercisesSchema, CardioWorkoutSchema } from "@/lib/validations/workouts"
import { Prisma, WorkoutType } from "@prisma/client"
import { createAuditLog } from "@/lib/audit/logger"
import { getCatalogItemById } from "@/lib/catalog/queries"
import { detectAndRecordPRs } from "@/lib/workouts/prs"
import { recomputeStreak } from "@/lib/workouts/streaks"
import { calculateSplits } from "@/lib/workouts/cardio/splits"
import type { SplitInput, HrZoneInput, GpsPoint } from "@/lib/validations/workouts"
import { onWorkoutCreated, onCardioCreated } from "@/lib/achievements/triggers"

type CardioSessionExtras = {
  splits?: SplitInput[]
  heartRateZones?: HrZoneInput[]
  gpsTrace?: GpsPoint[] | null
  maxHeartRate?: number | null
  distance?: number | null
  duration?: number
  distanceUnit?: string
}

function pickExtras(session: unknown, durationMin?: number): CardioSessionExtras {
  const s = (session as Record<string, unknown>) || {}
  return {
    splits: Array.isArray(s.splits) ? (s.splits as SplitInput[]) : undefined,
    heartRateZones: Array.isArray(s.heartRateZones)
      ? (s.heartRateZones as HrZoneInput[])
      : undefined,
    gpsTrace: Array.isArray(s.gpsTrace) ? (s.gpsTrace as GpsPoint[]) : null,
    maxHeartRate:
      typeof s.maxHeartRate === "number"
        ? (s.maxHeartRate as number)
        : null,
    distance: typeof s.distance === "number" ? s.distance : null,
    duration: durationMin,
    distanceUnit: typeof s.distanceUnit === "string" ? (s.distanceUnit as string) : "km",
  }
}

/**
 * Generate splits server-side when the user provided distance+duration but no
 * manual splits. Keeps user-entered splits untouched.
 */
function resolveSplits(extras: CardioSessionExtras): SplitInput[] {
  if (extras.splits && extras.splits.length > 0) return extras.splits
  if (!extras.distance || !extras.duration) return []
  return calculateSplits({
    distance: extras.distance,
    duration: extras.duration * 60, // form gives minutes; lib expects seconds
    unit: extras.distanceUnit === "m" ? "m" : "km",
  }).map((s) => ({
    splitNumber: s.splitNumber,
    distance: s.distance,
    duration: s.duration,
    pace: s.pace ?? null,
    avgHeartRate: null,
    elevationGain: s.elevationGain ?? null,
  }))
}

export async function createWorkout(formData: FormData) {
  try {
    const user = await requireAuth()

    const caloriesRaw = formData.get("caloriesBurned")
    const caloriesBurned = caloriesRaw ? parseFloat(caloriesRaw as string) : undefined

    // Parse form data
    const rawData = {
      name: formData.get("name"),
      date: formData.get("date"),
      duration: formData.get("duration") ? parseInt(formData.get("duration") as string) : undefined,
      notes: formData.get("notes") || undefined,
      exercises: JSON.parse(formData.get("exercises") as string || "[]"),
    }

    // Validate
    const validatedData = WorkoutWithExercisesSchema.parse(rawData)

    // Validate catalog items exist for each exercise
    for (const exercise of validatedData.exercises) {
      if (exercise.exerciseTypeId) {
        const exerciseType = await getCatalogItemById(exercise.exerciseTypeId, user.id)
        if (!exerciseType) {
          return { success: false, error: `Invalid exercise type ID: ${exercise.exerciseTypeId}` }
        }
      }
      if (exercise.muscleGroupId) {
        const muscleGroup = await getCatalogItemById(exercise.muscleGroupId, user.id)
        if (!muscleGroup) {
          return { success: false, error: `Invalid muscle group ID: ${exercise.muscleGroupId}` }
        }
      }
      if (exercise.equipmentId) {
        const equipment = await getCatalogItemById(exercise.equipmentId, user.id)
        if (!equipment) {
          return { success: false, error: `Invalid equipment ID: ${exercise.equipmentId}` }
        }
      }
    }

    // Create workout with exercises
    const workout = await prisma.workout.create({
      data: {
        userId: user.id, // ← RLS equivalent: always set userId
        name: validatedData.name,
        type: "GYM",
        date: new Date(validatedData.date + "T12:00:00"),
        duration: validatedData.duration,
        caloriesBurned: caloriesBurned || undefined,
        notes: validatedData.notes,
        exercises: {
          create: validatedData.exercises.map((exercise) => ({
            exerciseTypeId: exercise.exerciseTypeId,
            muscleGroupId: exercise.muscleGroupId,
            equipmentId: exercise.equipmentId,
            sets: exercise.sets,
            reps: exercise.reps,
            weight: exercise.weight,
            weightUnit: exercise.weightUnit || "kg",
            notes: exercise.notes,
            ...(exercise.setDetails && exercise.setDetails.length > 0 && {
              exerciseSets: {
                create: exercise.setDetails.map((sd) => ({
                  setNumber: sd.setNumber,
                  reps: sd.reps,
                  weight: sd.weight ?? null,
                  completed: sd.completed ?? true,
                })),
              },
            }),
          })),
        },
      },
      include: {
        exercises: {
          include: {
            exerciseType: true,
            muscleGroup: true,
            equipment: true,
            exerciseSets: true,
          }
        }
      },
    })

    // Detect 1RM PRs across the workout's exercises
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

    // Log workout creation
    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_CREATED",
      metadata: {
        workoutId: workout.id,
        workoutName: workout.name,
        newPrs: prResults.filter((r) => r.isNewPr).length,
      },
    })

    const unlockedAchievements = await onWorkoutCreated(user.id)

    revalidatePath("/dashboard/workouts")

    return { success: true, workout, unlockedAchievements }
  } catch (error: unknown) {
    console.error("Create workout error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create workout"
    }
  }
}

export async function deleteWorkout(workoutId: string) {
  try {
    const user = await requireAuth()

    // Verify ownership before deleting
    const workout = await prisma.workout.findFirst({
      where: {
        id: workoutId,
        userId: user.id, // ← Authorization check
      },
    })

    if (!workout) {
      return { success: false, error: "Workout not found or access denied" }
    }

    // Capture workout name before deleting
    const workoutName = workout.name

    // Log before deleting
    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_DELETED",
      metadata: { workoutId, workoutName },
    })

    // Delete workout (exercises will cascade delete)
    await prisma.workout.delete({
      where: { id: workoutId },
    })

    await recomputeStreak(user.id)

    revalidatePath("/dashboard/workouts")

    return { success: true }
  } catch (error: unknown) {
    console.error("Delete workout error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to delete workout" }
  }
}

export async function updateWorkout(workoutId: string, formData: FormData) {
  try {
    const user = await requireAuth()

    // Verify ownership
    const existingWorkout = await prisma.workout.findFirst({
      where: {
        id: workoutId,
        userId: user.id, // ← Authorization check
      },
    })

    if (!existingWorkout) {
      return { success: false, error: "Workout not found or access denied" }
    }

    const caloriesRawUpdate = formData.get("caloriesBurned")
    const caloriesBurnedUpdate = caloriesRawUpdate ? parseFloat(caloriesRawUpdate as string) : undefined

    // Parse and validate
    const rawData = {
      name: formData.get("name"),
      date: formData.get("date"),
      duration: formData.get("duration") ? parseInt(formData.get("duration") as string) : undefined,
      notes: formData.get("notes") || undefined,
      exercises: JSON.parse(formData.get("exercises") as string || "[]"),
    }

    const validatedData = WorkoutWithExercisesSchema.parse(rawData)

    // Validate catalog items exist for each exercise
    for (const exercise of validatedData.exercises) {
      if (exercise.exerciseTypeId) {
        const exerciseType = await getCatalogItemById(exercise.exerciseTypeId, user.id)
        if (!exerciseType) {
          return { success: false, error: `Invalid exercise type ID: ${exercise.exerciseTypeId}` }
        }
      }
      if (exercise.muscleGroupId) {
        const muscleGroup = await getCatalogItemById(exercise.muscleGroupId, user.id)
        if (!muscleGroup) {
          return { success: false, error: `Invalid muscle group ID: ${exercise.muscleGroupId}` }
        }
      }
      if (exercise.equipmentId) {
        const equipment = await getCatalogItemById(exercise.equipmentId, user.id)
        if (!equipment) {
          return { success: false, error: `Invalid equipment ID: ${exercise.equipmentId}` }
        }
      }
    }

    // Update workout and replace exercises
    const workout = await prisma.$transaction(async (tx) => {
      // Delete old exercises
      await tx.exercise.deleteMany({
        where: { workoutId },
      })

      // Update workout with new exercises
      return tx.workout.update({
        where: { id: workoutId },
        data: {
          name: validatedData.name,
          date: new Date(validatedData.date + "T12:00:00"),
          duration: validatedData.duration,
          caloriesBurned: caloriesBurnedUpdate || undefined,
          notes: validatedData.notes,
          exercises: {
            create: validatedData.exercises.map((exercise) => ({
              exerciseTypeId: exercise.exerciseTypeId,
              muscleGroupId: exercise.muscleGroupId,
              equipmentId: exercise.equipmentId,
              sets: exercise.sets,
              reps: exercise.reps,
              weight: exercise.weight,
              weightUnit: exercise.weightUnit || "kg",
              notes: exercise.notes,
              ...(exercise.setDetails && exercise.setDetails.length > 0 && {
                exerciseSets: {
                  create: exercise.setDetails.map((sd) => ({
                    setNumber: sd.setNumber,
                    reps: sd.reps,
                    weight: sd.weight ?? null,
                    completed: sd.completed ?? true,
                  })),
                },
              }),
            })),
          },
        },
        include: {
          exercises: {
            include: {
              exerciseType: true,
              muscleGroup: true,
              equipment: true,
              exerciseSets: true,
            }
          }
        },
      })
    })

    // Re-evaluate 1RM PRs after update (old exercises were deleted, new IDs created)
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

    // Log workout update
    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_UPDATED",
      metadata: {
        workoutId,
        workoutName: validatedData.name,
        newPrs: prResults.filter((r) => r.isNewPr).length,
      },
    })

    const unlockedAchievements = await onWorkoutCreated(user.id)

    revalidatePath("/dashboard/workouts")

    return { success: true, workout, unlockedAchievements }
  } catch (error: unknown) {
    console.error("Update workout error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to update workout" }
  }
}

// ============================================
// CARDIO WORKOUT ACTIONS
// ============================================

export async function createCardioWorkout(formData: FormData) {
  try {
    const user = await requireAuth()

    const rawData = {
      name: formData.get("name"),
      type: formData.get("type"),
      date: formData.get("date"),
      duration: formData.get("duration") ? parseInt(formData.get("duration") as string) : undefined,
      caloriesBurned: formData.get("caloriesBurned") ? parseFloat(formData.get("caloriesBurned") as string) : undefined,
      notes: formData.get("notes") || undefined,
      session: JSON.parse(formData.get("session") as string || "{}"),
    }

    const validatedData = CardioWorkoutSchema.parse(rawData)

    const extras = pickExtras(validatedData.session, validatedData.duration)
    const splitsToWrite = resolveSplits(extras)

    const workout = await prisma.$transaction(async (tx) => {
      const newWorkout = await tx.workout.create({
        data: {
          userId: user.id,
          name: validatedData.name,
          type: validatedData.type as WorkoutType,
          date: new Date(validatedData.date + "T12:00:00"),
          duration: validatedData.duration,
          caloriesBurned: validatedData.caloriesBurned,
          notes: validatedData.notes,
        },
      })

      const session = await tx.cardioSession.create({
        data: {
          workoutId: newWorkout.id,
          distance: validatedData.session.distance,
          distanceUnit: "distanceUnit" in validatedData.session ? validatedData.session.distanceUnit : "km",
          pace: "pace" in validatedData.session ? validatedData.session.pace : undefined,
          avgSpeed: "avgSpeed" in validatedData.session ? validatedData.session.avgSpeed : undefined,
          maxSpeed: "maxSpeed" in validatedData.session ? validatedData.session.maxSpeed : undefined,
          elevationGain: "elevationGain" in validatedData.session ? validatedData.session.elevationGain : undefined,
          avgHeartRate: "avgHeartRate" in validatedData.session ? validatedData.session.avgHeartRate : undefined,
          maxHeartRate: extras.maxHeartRate ?? undefined,
          gpsTrace: extras.gpsTrace && extras.gpsTrace.length > 0 ? extras.gpsTrace : undefined,
          laps: "laps" in validatedData.session ? validatedData.session.laps : undefined,
          poolSize: "poolSize" in validatedData.session ? (validatedData.session.poolSize ? parseInt(validatedData.session.poolSize) : undefined) : undefined,
          strokeType: "strokeType" in validatedData.session ? validatedData.session.strokeType : undefined,
        },
      })

      if (splitsToWrite.length > 0) {
        await tx.cardioSplit.createMany({
          data: splitsToWrite.map((s) => ({
            sessionId: session.id,
            splitNumber: s.splitNumber,
            distance: s.distance,
            duration: s.duration,
            pace: s.pace ?? null,
            avgHeartRate: s.avgHeartRate ?? null,
            elevationGain: s.elevationGain ?? null,
          })),
        })
      }

      if (extras.heartRateZones && extras.heartRateZones.length > 0) {
        await tx.cardioHeartRateZone.createMany({
          data: extras.heartRateZones.map((z) => ({
            sessionId: session.id,
            zone: z.zone,
            durationSeconds: z.durationSeconds,
            percentageInZone: z.percentageInZone,
          })),
        })
      }

      return tx.workout.findUnique({
        where: { id: newWorkout.id },
        include: { cardioSession: true },
      })
    })

    await recomputeStreak(user.id)

    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_CREATED",
      metadata: {
        workoutId: workout?.id,
        workoutName: validatedData.name,
        type: validatedData.type,
        splitCount: splitsToWrite.length,
      },
    })

    const unlockedAchievements = await onCardioCreated(user.id)

    revalidatePath("/dashboard/workouts")

    return { success: true, workout, unlockedAchievements }
  } catch (error: unknown) {
    console.error("Create cardio workout error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to create cardio workout" }
  }
}

export async function updateCardioWorkout(workoutId: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const existingWorkout = await prisma.workout.findFirst({
      where: { id: workoutId, userId: user.id },
    })

    if (!existingWorkout) {
      return { success: false, error: "Workout not found or access denied" }
    }

    const rawData = {
      name: formData.get("name"),
      type: formData.get("type"),
      date: formData.get("date"),
      duration: formData.get("duration") ? parseInt(formData.get("duration") as string) : undefined,
      caloriesBurned: formData.get("caloriesBurned") ? parseFloat(formData.get("caloriesBurned") as string) : undefined,
      notes: formData.get("notes") || undefined,
      session: JSON.parse(formData.get("session") as string || "{}"),
    }

    const validatedData = CardioWorkoutSchema.parse(rawData)

    const extras = pickExtras(validatedData.session, validatedData.duration)
    const splitsToWrite = resolveSplits(extras)

    const workout = await prisma.$transaction(async (tx) => {
      await tx.workout.update({
        where: { id: workoutId },
        data: {
          name: validatedData.name,
          type: validatedData.type as WorkoutType,
          date: new Date(validatedData.date + "T12:00:00"),
          duration: validatedData.duration,
          caloriesBurned: validatedData.caloriesBurned,
          notes: validatedData.notes,
        },
      })

      const session = await tx.cardioSession.upsert({
        where: { workoutId },
        create: {
          workoutId,
          distance: validatedData.session.distance,
          distanceUnit: "distanceUnit" in validatedData.session ? validatedData.session.distanceUnit : "km",
          pace: "pace" in validatedData.session ? validatedData.session.pace : undefined,
          avgSpeed: "avgSpeed" in validatedData.session ? validatedData.session.avgSpeed : undefined,
          maxSpeed: "maxSpeed" in validatedData.session ? validatedData.session.maxSpeed : undefined,
          elevationGain: "elevationGain" in validatedData.session ? validatedData.session.elevationGain : undefined,
          avgHeartRate: "avgHeartRate" in validatedData.session ? validatedData.session.avgHeartRate : undefined,
          maxHeartRate: extras.maxHeartRate ?? undefined,
          gpsTrace: extras.gpsTrace && extras.gpsTrace.length > 0 ? extras.gpsTrace : undefined,
          laps: "laps" in validatedData.session ? validatedData.session.laps : undefined,
          poolSize: "poolSize" in validatedData.session ? (validatedData.session.poolSize ? parseInt(validatedData.session.poolSize) : undefined) : undefined,
          strokeType: "strokeType" in validatedData.session ? validatedData.session.strokeType : undefined,
        },
        update: {
          distance: validatedData.session.distance,
          distanceUnit: "distanceUnit" in validatedData.session ? validatedData.session.distanceUnit : "km",
          pace: "pace" in validatedData.session ? validatedData.session.pace : null,
          avgSpeed: "avgSpeed" in validatedData.session ? validatedData.session.avgSpeed : null,
          maxSpeed: "maxSpeed" in validatedData.session ? validatedData.session.maxSpeed : null,
          elevationGain: "elevationGain" in validatedData.session ? validatedData.session.elevationGain : null,
          avgHeartRate: "avgHeartRate" in validatedData.session ? validatedData.session.avgHeartRate : null,
          maxHeartRate: extras.maxHeartRate ?? null,
          gpsTrace:
            extras.gpsTrace && extras.gpsTrace.length > 0
              ? (extras.gpsTrace as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          laps: "laps" in validatedData.session ? validatedData.session.laps : null,
          poolSize: "poolSize" in validatedData.session ? (validatedData.session.poolSize ? parseInt(validatedData.session.poolSize) : null) : null,
          strokeType: "strokeType" in validatedData.session ? validatedData.session.strokeType : null,
        },
      })

      // Replace splits and zones (delete + createMany)
      await tx.cardioSplit.deleteMany({ where: { sessionId: session.id } })
      if (splitsToWrite.length > 0) {
        await tx.cardioSplit.createMany({
          data: splitsToWrite.map((s) => ({
            sessionId: session.id,
            splitNumber: s.splitNumber,
            distance: s.distance,
            duration: s.duration,
            pace: s.pace ?? null,
            avgHeartRate: s.avgHeartRate ?? null,
            elevationGain: s.elevationGain ?? null,
          })),
        })
      }

      await tx.cardioHeartRateZone.deleteMany({ where: { sessionId: session.id } })
      if (extras.heartRateZones && extras.heartRateZones.length > 0) {
        await tx.cardioHeartRateZone.createMany({
          data: extras.heartRateZones.map((z) => ({
            sessionId: session.id,
            zone: z.zone,
            durationSeconds: z.durationSeconds,
            percentageInZone: z.percentageInZone,
          })),
        })
      }

      return tx.workout.findUnique({
        where: { id: workoutId },
        include: { cardioSession: true },
      })
    })

    await recomputeStreak(user.id)

    await createAuditLog({
      userId: user.id,
      action: "WORKOUT_UPDATED",
      metadata: {
        workoutId,
        workoutName: validatedData.name,
        type: validatedData.type,
        splitCount: splitsToWrite.length,
      },
    })

    const unlockedAchievements = await onCardioCreated(user.id)

    revalidatePath("/dashboard/workouts")

    return { success: true, workout, unlockedAchievements }
  } catch (error: unknown) {
    console.error("Update cardio workout error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to update cardio workout" }
  }
}
