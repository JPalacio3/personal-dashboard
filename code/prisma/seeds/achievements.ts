/**
 * Initial achievement catalogue. Each entry is upserted by `code` so re-running
 * the seed is idempotent and safe in production. Add new ones at the bottom —
 * sortOrder controls grid ordering within a category.
 */

import { PrismaClient, Prisma, type AchievementCategory } from '@prisma/client'

interface SeedItem {
  code: string
  name: string
  description: string
  category: AchievementCategory
  icon: string
  threshold: Record<string, unknown>
  sortOrder: number
}

const ACHIEVEMENTS: SeedItem[] = [
  // ========== GENERAL ==========
  {
    code: 'FIRST_WORKOUT',
    name: 'Primer paso',
    description: 'Registraste tu primer entrenamiento',
    category: 'GENERAL',
    icon: '🎯',
    threshold: { kind: 'WORKOUT_COUNT', count: 1 },
    sortOrder: 1,
  },
  {
    code: 'FIRST_MEAL',
    name: 'Primera comida',
    description: 'Registraste tu primera comida',
    category: 'GENERAL',
    icon: '🍽️',
    threshold: { kind: 'MEAL_COUNT', count: 1 },
    sortOrder: 2,
  },
  {
    code: 'WORKOUTS_10',
    name: '10 entrenamientos',
    description: 'Acumulaste 10 entrenamientos',
    category: 'GENERAL',
    icon: '🔟',
    threshold: { kind: 'WORKOUT_COUNT', count: 10 },
    sortOrder: 3,
  },
  {
    code: 'WORKOUTS_50',
    name: '50 entrenamientos',
    description: 'Acumulaste 50 entrenamientos',
    category: 'GENERAL',
    icon: '💯',
    threshold: { kind: 'WORKOUT_COUNT', count: 50 },
    sortOrder: 4,
  },
  {
    code: 'WORKOUTS_100',
    name: 'Centurión',
    description: '100 entrenamientos completados',
    category: 'GENERAL',
    icon: '🏆',
    threshold: { kind: 'WORKOUT_COUNT', count: 100 },
    sortOrder: 5,
  },

  // ========== GYM_VOLUME (gym workouts count) ==========
  {
    code: 'GYM_5',
    name: 'Gym Beginner',
    description: '5 entrenamientos de gym',
    category: 'GYM_VOLUME',
    icon: '💪',
    threshold: { kind: 'GYM_WORKOUT_COUNT', count: 5 },
    sortOrder: 1,
  },
  {
    code: 'GYM_25',
    name: 'Gym Regular',
    description: '25 entrenamientos de gym',
    category: 'GYM_VOLUME',
    icon: '🏋️',
    threshold: { kind: 'GYM_WORKOUT_COUNT', count: 25 },
    sortOrder: 2,
  },
  {
    code: 'GYM_100',
    name: 'Gym Veteran',
    description: '100 entrenamientos de gym',
    category: 'GYM_VOLUME',
    icon: '🦾',
    threshold: { kind: 'GYM_WORKOUT_COUNT', count: 100 },
    sortOrder: 3,
  },

  // ========== GYM_STREAK ==========
  {
    code: 'STREAK_3',
    name: 'Constancia inicial',
    description: '3 días seguidos entrenando',
    category: 'GYM_STREAK',
    icon: '🔥',
    threshold: { kind: 'STREAK_DAYS', days: 3 },
    sortOrder: 1,
  },
  {
    code: 'STREAK_7',
    name: 'Una semana intacta',
    description: '7 días seguidos entrenando',
    category: 'GYM_STREAK',
    icon: '🔥',
    threshold: { kind: 'STREAK_DAYS', days: 7 },
    sortOrder: 2,
  },
  {
    code: 'STREAK_14',
    name: 'Quincena imparable',
    description: '14 días seguidos entrenando',
    category: 'GYM_STREAK',
    icon: '🔥',
    threshold: { kind: 'STREAK_DAYS', days: 14 },
    sortOrder: 3,
  },
  {
    code: 'STREAK_30',
    name: 'Mes perfecto',
    description: '30 días seguidos entrenando',
    category: 'GYM_STREAK',
    icon: '🌟',
    threshold: { kind: 'STREAK_DAYS', days: 30 },
    sortOrder: 4,
  },
  {
    code: 'STREAK_100',
    name: 'Triple dígito',
    description: '100 días seguidos entrenando',
    category: 'GYM_STREAK',
    icon: '👑',
    threshold: { kind: 'STREAK_DAYS', days: 100 },
    sortOrder: 5,
  },

  // ========== GYM_PR (1RM milestones — bench press y squats como ejemplos) ==========
  {
    code: 'BENCH_60KG',
    name: 'Bench 60kg',
    description: '1RM estimado de 60kg en press de banca',
    category: 'GYM_PR',
    icon: '🏋️',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'bench-press', weightKg: 60 },
    sortOrder: 1,
  },
  {
    code: 'BENCH_100KG',
    name: 'Plate Club (Bench)',
    description: '1RM estimado de 100kg en press de banca',
    category: 'GYM_PR',
    icon: '🥇',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'bench-press', weightKg: 100 },
    sortOrder: 2,
  },
  {
    code: 'SQUAT_100KG',
    name: 'Sentadilla 100kg',
    description: '1RM estimado de 100kg en sentadilla',
    category: 'GYM_PR',
    icon: '🦵',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'squat', weightKg: 100 },
    sortOrder: 3,
  },
  {
    code: 'SQUAT_140KG',
    name: 'Sentadilla 140kg',
    description: '1RM estimado de 140kg en sentadilla',
    category: 'GYM_PR',
    icon: '🦾',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'squat', weightKg: 140 },
    sortOrder: 4,
  },
  {
    code: 'DEADLIFT_120KG',
    name: 'Peso muerto 120kg',
    description: '1RM estimado de 120kg en peso muerto',
    category: 'GYM_PR',
    icon: '⚔️',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'deadlift', weightKg: 120 },
    sortOrder: 5,
  },
  {
    code: 'DEADLIFT_180KG',
    name: 'Peso muerto 180kg',
    description: '1RM estimado de 180kg en peso muerto',
    category: 'GYM_PR',
    icon: '🛡️',
    threshold: { kind: 'ONE_RM_VALUE', exerciseSlug: 'deadlift', weightKg: 180 },
    sortOrder: 6,
  },

  // ========== CARDIO_DISTANCE ==========
  {
    code: 'RUN_5K',
    name: 'Primera 5K',
    description: 'Corriste 5 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🏃',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 5, cardioType: 'RUNNING' },
    sortOrder: 1,
  },
  {
    code: 'RUN_10K',
    name: 'Primera 10K',
    description: 'Corriste 10 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🏃‍♂️',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 10, cardioType: 'RUNNING' },
    sortOrder: 2,
  },
  {
    code: 'HALF_MARATHON',
    name: 'Media maratón',
    description: 'Corriste 21.1 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🥈',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 21.1, cardioType: 'RUNNING' },
    sortOrder: 3,
  },
  {
    code: 'MARATHON',
    name: 'Maratón',
    description: 'Corriste 42.2 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🥇',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 42.2, cardioType: 'RUNNING' },
    sortOrder: 4,
  },
  {
    code: 'RUN_TOTAL_50K',
    name: '50 km acumulados',
    description: 'Sumaste 50 km corriendo',
    category: 'CARDIO_DISTANCE',
    icon: '📏',
    threshold: { kind: 'CARDIO_TOTAL_DISTANCE', distanceKm: 50, cardioType: 'RUNNING' },
    sortOrder: 5,
  },
  {
    code: 'RUN_TOTAL_500K',
    name: '500 km acumulados',
    description: 'Sumaste 500 km corriendo',
    category: 'CARDIO_DISTANCE',
    icon: '🏆',
    threshold: { kind: 'CARDIO_TOTAL_DISTANCE', distanceKm: 500, cardioType: 'RUNNING' },
    sortOrder: 6,
  },
  {
    code: 'CYCLING_50K',
    name: 'Cycling 50K',
    description: 'Pedaleaste 50 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🚴',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 50, cardioType: 'CYCLING' },
    sortOrder: 7,
  },
  {
    code: 'CYCLING_100K',
    name: 'Cycling 100K',
    description: 'Pedaleaste 100 km en una sesión',
    category: 'CARDIO_DISTANCE',
    icon: '🚵',
    threshold: { kind: 'CARDIO_SINGLE_DISTANCE', distanceKm: 100, cardioType: 'CYCLING' },
    sortOrder: 8,
  },

  // ========== CARDIO_PACE ==========
  {
    code: 'PACE_SUB6',
    name: 'Sub-6 min/km',
    description: 'Corriste a menos de 6:00 min/km',
    category: 'CARDIO_PACE',
    icon: '⚡',
    threshold: { kind: 'CARDIO_BEST_PACE', secondsPerKm: 360, cardioType: 'RUNNING' },
    sortOrder: 1,
  },
  {
    code: 'PACE_SUB5',
    name: 'Sub-5 min/km',
    description: 'Corriste a menos de 5:00 min/km',
    category: 'CARDIO_PACE',
    icon: '⚡',
    threshold: { kind: 'CARDIO_BEST_PACE', secondsPerKm: 300, cardioType: 'RUNNING' },
    sortOrder: 2,
  },
  {
    code: 'PACE_SUB4',
    name: 'Sub-4 min/km',
    description: 'Corriste a menos de 4:00 min/km',
    category: 'CARDIO_PACE',
    icon: '🚀',
    threshold: { kind: 'CARDIO_BEST_PACE', secondsPerKm: 240, cardioType: 'RUNNING' },
    sortOrder: 3,
  },

  // ========== NUTRITION_STREAK ==========
  {
    code: 'NUTRITION_3',
    name: '3 días registrando',
    description: 'Registraste comidas 3 días seguidos',
    category: 'NUTRITION_STREAK',
    icon: '🥗',
    threshold: { kind: 'NUTRITION_STREAK', days: 3 },
    sortOrder: 1,
  },
  {
    code: 'NUTRITION_7',
    name: 'Semana saludable',
    description: 'Registraste comidas 7 días seguidos',
    category: 'NUTRITION_STREAK',
    icon: '🥦',
    threshold: { kind: 'NUTRITION_STREAK', days: 7 },
    sortOrder: 2,
  },
  {
    code: 'NUTRITION_30',
    name: 'Mes consciente',
    description: 'Registraste comidas 30 días seguidos',
    category: 'NUTRITION_STREAK',
    icon: '🌱',
    threshold: { kind: 'NUTRITION_STREAK', days: 30 },
    sortOrder: 3,
  },
  {
    code: 'MEALS_50',
    name: '50 comidas registradas',
    description: 'Acumulaste 50 entradas en el diario nutricional',
    category: 'NUTRITION_STREAK',
    icon: '📓',
    threshold: { kind: 'MEAL_COUNT', count: 50 },
    sortOrder: 4,
  },

  // ========== FAMILY_EVENT_HOST ==========
  {
    code: 'FAMILY_FIRST_EVENT',
    name: 'Anfitrión',
    description: 'Creaste tu primer evento familiar',
    category: 'FAMILY_EVENT_HOST',
    icon: '🎉',
    threshold: { kind: 'FAMILY_EVENT_COUNT', count: 1 },
    sortOrder: 1,
  },
  {
    code: 'FAMILY_EVENTS_10',
    name: 'Organizador',
    description: 'Creaste 10 eventos familiares',
    category: 'FAMILY_EVENT_HOST',
    icon: '🗓️',
    threshold: { kind: 'FAMILY_EVENT_COUNT', count: 10 },
    sortOrder: 2,
  },
]

export async function seedAchievements(prisma: PrismaClient) {
  console.log('🌱 Seeding Achievements catalog...')
  let created = 0
  let updated = 0

  for (const a of ACHIEVEMENTS) {
    const existing = await prisma.achievement.findUnique({ where: { code: a.code } })
    const threshold = a.threshold as Prisma.InputJsonValue
    if (existing) {
      await prisma.achievement.update({
        where: { code: a.code },
        data: {
          name: a.name,
          description: a.description,
          category: a.category,
          icon: a.icon,
          threshold,
          sortOrder: a.sortOrder,
          isActive: true,
        },
      })
      updated += 1
    } else {
      await prisma.achievement.create({
        data: {
          code: a.code,
          name: a.name,
          description: a.description,
          category: a.category,
          icon: a.icon,
          threshold,
          sortOrder: a.sortOrder,
          isActive: true,
        },
      })
      created += 1
    }
  }

  console.log(`✅ Achievements seeded: ${created} new, ${updated} updated (${ACHIEVEMENTS.length} total)`)
}
