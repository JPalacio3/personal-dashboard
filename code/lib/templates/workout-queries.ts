import { prisma } from "@/lib/db/prisma"
import type {
  WorkoutTemplateWithExercisesInput,
  UpdateWorkoutTemplateInput,
  CardioWorkoutTemplateInput,
  UpdateCardioWorkoutTemplateInput
} from "@/lib/validations/templates"
import type { WorkoutType } from "@prisma/client"

// ============================================
// GET WORKOUT TEMPLATES
// ============================================

export async function getWorkoutTemplates(userId: string, filters?: {
  type?: WorkoutType
  isPublic?: boolean
  difficulty?: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"
  tags?: string[]
  search?: string
  take?: number
  skip?: number
}) {
  const where: Record<string, unknown> = {
    OR: [
      { userId, isPublic: false },
      { isPublic: true }
    ]
  }

  if (filters?.type) {
    where.type = filters.type
  }

  if (filters?.difficulty) {
    where.difficulty = filters.difficulty
  }

  if (filters?.tags && filters.tags.length > 0) {
    where.tags = {
      hasSome: filters.tags
    }
  }

  if (filters?.search) {
    const existingAnd = Array.isArray(where.AND) ? where.AND : []
    where.AND = [
      ...existingAnd,
      {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { description: { contains: filters.search, mode: 'insensitive' } }
        ]
      }
    ]
  }

  const take = filters?.take ?? 50
  const skip = filters?.skip ?? 0

  const [templates, total] = await Promise.all([
    prisma.workoutTemplate.findMany({
      where,
      include: {
        exercises: {
          include: {
            exerciseType: true,
            muscleGroup: true,
            equipment: true
          },
          orderBy: {
            sortOrder: 'asc'
          }
        },
        cardioTarget: true,
        user: {
          select: {
            name: true,
            email: true
          }
        }
      },
      orderBy: [
        { isPublic: 'desc' },
        { updatedAt: 'desc' }
      ],
      take,
      skip
    }),
    prisma.workoutTemplate.count({ where })
  ])

  return { templates, total }
}

// ============================================
// GET WORKOUT TEMPLATE BY ID
// ============================================

export async function getWorkoutTemplateById(id: string, userId: string) {
  const template = await prisma.workoutTemplate.findFirst({
    where: {
      id,
      OR: [
        { userId },           // User owns it
        { isPublic: true }    // Or it's public
      ]
    },
    include: {
      exercises: {
        include: {
          exerciseType: true,
          muscleGroup: true,
          equipment: true
        },
        orderBy: {
          sortOrder: 'asc'
        }
      },
      cardioTarget: true,
      user: {
        select: {
          name: true,
          email: true
        }
      }
    }
  })

  if (!template) {
    throw new Error("Template not found or access denied")
  }

  return template
}

// ============================================
// CREATE WORKOUT TEMPLATE (GYM)
// ============================================

export async function createWorkoutTemplate(
  userId: string,
  data: WorkoutTemplateWithExercisesInput
) {
  const template = await prisma.workoutTemplate.create({
    data: {
      userId,
      name: data.name,
      description: data.description || null,
      type: data.type || "GYM",
      isPublic: data.isPublic,
      difficulty: data.difficulty || null,
      tags: data.tags,
      exercises: {
        create: data.exercises.map((ex, index) => ({
          exerciseTypeId: ex.exerciseTypeId || null,
          muscleGroupId: ex.muscleGroupId || null,
          equipmentId: ex.equipmentId || null,
          sets: ex.sets,
          reps: ex.reps,
          weight: ex.weight || null,
          weightUnit: ex.weightUnit || "kg",
          notes: ex.notes || null,
          sortOrder: ex.sortOrder ?? index
        }))
      }
    },
    include: {
      exercises: {
        include: {
          exerciseType: true,
          muscleGroup: true,
          equipment: true
        },
        orderBy: {
          sortOrder: 'asc'
        }
      }
    }
  })

  return template
}

// ============================================
// CREATE CARDIO WORKOUT TEMPLATE
// ============================================

export async function createCardioWorkoutTemplate(
  userId: string,
  data: CardioWorkoutTemplateInput
) {
  const template = await prisma.workoutTemplate.create({
    data: {
      userId,
      name: data.name,
      description: data.description || null,
      type: data.type,
      isPublic: data.isPublic,
      difficulty: data.difficulty || null,
      tags: data.tags,
      cardioTarget: {
        create: {
          duration: data.cardioTarget.duration ?? null,
          distance: data.cardioTarget.distance ?? null,
          distanceUnit: data.cardioTarget.distanceUnit ?? null,
          caloriesBurned: data.cardioTarget.caloriesBurned ?? null,
          avgHeartRate: data.cardioTarget.avgHeartRate ?? null,
          laps: data.cardioTarget.laps ?? null,
          poolSize: data.cardioTarget.poolSize ?? null,
          strokeType: data.cardioTarget.strokeType ?? null,
          pace: data.cardioTarget.pace ?? null,
          elevationGain: data.cardioTarget.elevationGain ?? null,
          avgSpeed: data.cardioTarget.avgSpeed ?? null,
          maxSpeed: data.cardioTarget.maxSpeed ?? null,
        }
      }
    },
    include: {
      cardioTarget: true,
      user: {
        select: {
          name: true,
          email: true
        }
      }
    }
  })

  return template
}

// ============================================
// UPDATE WORKOUT TEMPLATE (GYM)
// ============================================

export async function updateWorkoutTemplate(
  id: string,
  userId: string,
  data: UpdateWorkoutTemplateInput
) {
  // Verify ownership
  const existing = await prisma.workoutTemplate.findFirst({
    where: { id, userId }
  })

  if (!existing) {
    throw new Error("Template not found or access denied")
  }

  // Update template
  const template = await prisma.workoutTemplate.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description || null,
      isPublic: data.isPublic,
      difficulty: data.difficulty || null,
      tags: data.tags,
      // If exercises provided, replace all
      ...(data.exercises && {
        exercises: {
          deleteMany: {}, // Delete all existing
          create: data.exercises.map((ex, index) => ({
            exerciseTypeId: ex.exerciseTypeId || null,
            muscleGroupId: ex.muscleGroupId || null,
            equipmentId: ex.equipmentId || null,
            sets: ex.sets,
            reps: ex.reps,
            weight: ex.weight || null,
            weightUnit: ex.weightUnit || "kg",
            notes: ex.notes || null,
            sortOrder: ex.sortOrder ?? index
          }))
        }
      })
    },
    include: {
      exercises: {
        include: {
          exerciseType: true,
          muscleGroup: true,
          equipment: true
        },
        orderBy: {
          sortOrder: 'asc'
        }
      }
    }
  })

  return template
}

// ============================================
// UPDATE CARDIO WORKOUT TEMPLATE
// ============================================

export async function updateCardioWorkoutTemplate(
  id: string,
  userId: string,
  data: UpdateCardioWorkoutTemplateInput
) {
  const existing = await prisma.workoutTemplate.findFirst({
    where: { id, userId }
  })

  if (!existing) {
    throw new Error("Template not found or access denied")
  }

  const template = await prisma.workoutTemplate.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description || null,
      type: data.type,
      isPublic: data.isPublic,
      difficulty: data.difficulty || null,
      tags: data.tags,
      ...(data.cardioTarget && {
        cardioTarget: {
          upsert: {
            create: {
              duration: data.cardioTarget.duration ?? null,
              distance: data.cardioTarget.distance ?? null,
              distanceUnit: data.cardioTarget.distanceUnit ?? null,
              caloriesBurned: data.cardioTarget.caloriesBurned ?? null,
              avgHeartRate: data.cardioTarget.avgHeartRate ?? null,
              laps: data.cardioTarget.laps ?? null,
              poolSize: data.cardioTarget.poolSize ?? null,
              strokeType: data.cardioTarget.strokeType ?? null,
              pace: data.cardioTarget.pace ?? null,
              elevationGain: data.cardioTarget.elevationGain ?? null,
              avgSpeed: data.cardioTarget.avgSpeed ?? null,
              maxSpeed: data.cardioTarget.maxSpeed ?? null,
            },
            update: {
              duration: data.cardioTarget.duration ?? null,
              distance: data.cardioTarget.distance ?? null,
              distanceUnit: data.cardioTarget.distanceUnit ?? null,
              caloriesBurned: data.cardioTarget.caloriesBurned ?? null,
              avgHeartRate: data.cardioTarget.avgHeartRate ?? null,
              laps: data.cardioTarget.laps ?? null,
              poolSize: data.cardioTarget.poolSize ?? null,
              strokeType: data.cardioTarget.strokeType ?? null,
              pace: data.cardioTarget.pace ?? null,
              elevationGain: data.cardioTarget.elevationGain ?? null,
              avgSpeed: data.cardioTarget.avgSpeed ?? null,
              maxSpeed: data.cardioTarget.maxSpeed ?? null,
            }
          }
        }
      })
    },
    include: {
      cardioTarget: true,
      user: {
        select: {
          name: true,
          email: true
        }
      }
    }
  })

  return template
}

// ============================================
// DELETE WORKOUT TEMPLATE
// ============================================

export async function deleteWorkoutTemplate(id: string, userId: string) {
  // Verify ownership
  const existing = await prisma.workoutTemplate.findFirst({
    where: { id, userId }
  })

  if (!existing) {
    throw new Error("Template not found or access denied")
  }

  await prisma.workoutTemplate.delete({
    where: { id }
  })

  return { success: true }
}

// ============================================
// LOAD WORKOUT TEMPLATE (for creating workout)
// ============================================

export async function loadWorkoutTemplate(id: string, userId: string) {
  const template = await getWorkoutTemplateById(id, userId)

  if (template.type === "GYM") {
    return {
      type: "GYM" as const,
      name: template.name,
      exercises: template.exercises.map(ex => ({
        exerciseTypeId: ex.exerciseTypeId,
        muscleGroupId: ex.muscleGroupId,
        equipmentId: ex.equipmentId,
        sets: ex.sets,
        reps: ex.reps,
        weight: ex.weight,
        weightUnit: ex.weightUnit,
        notes: ex.notes
      }))
    }
  }

  // Cardio template
  return {
    type: template.type,
    name: template.name,
    cardioTarget: template.cardioTarget ? {
      duration: template.cardioTarget.duration,
      distance: template.cardioTarget.distance,
      distanceUnit: template.cardioTarget.distanceUnit,
      caloriesBurned: template.cardioTarget.caloriesBurned,
      avgHeartRate: template.cardioTarget.avgHeartRate,
      laps: template.cardioTarget.laps,
      poolSize: template.cardioTarget.poolSize,
      strokeType: template.cardioTarget.strokeType,
      pace: template.cardioTarget.pace,
      elevationGain: template.cardioTarget.elevationGain,
      avgSpeed: template.cardioTarget.avgSpeed,
      maxSpeed: template.cardioTarget.maxSpeed,
    } : null
  }
}
