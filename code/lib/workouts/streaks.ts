/**
 * Workout streaks and daily activity aggregation.
 *
 * `recomputeStreak` is idempotent — it scans the user's workouts and rebuilds
 * the WorkoutStreak row from scratch. Called after every workout CRUD so the
 * home page can render the current streak in O(1).
 *
 * `getDailyActivity` returns per-day workout counts and total volume in a date
 * range. Used by the heatmap (year-grid) and calendar (month-grid).
 */

import { prisma } from "@/lib/db/prisma"

const LBS_TO_KG = 0.453592
const ONE_DAY_MS = 24 * 60 * 60 * 1000

function toKg(weight: number | null, weightUnit: string): number {
  if (weight === null) return 0
  return weightUnit === "lbs" ? weight * LBS_TO_KG : weight
}

/**
 * Truncate a Date to the start of its UTC day. Streaks compare days, not
 * timestamps — using UTC midnight avoids DST surprises and keeps the math
 * stable across timezones.
 */
function dayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / ONE_DAY_MS)
}

/**
 * Recompute the WorkoutStreak row from the user's full workout history.
 * Idempotent: safe to call multiple times.
 */
export async function recomputeStreak(userId: string): Promise<{
  currentStreak: number
  longestStreak: number
  lastWorkoutDate: Date | null
}> {
  const workouts = await prisma.workout.findMany({
    where: { userId, deletedAt: null },
    select: { date: true },
    orderBy: { date: "asc" },
  })

  // Collapse to unique workout days (UTC).
  const dayKeys = new Set<number>()
  for (const w of workouts) {
    dayKeys.add(dayStart(w.date).getTime())
  }
  const uniqueDays = Array.from(dayKeys)
    .sort((a, b) => a - b)
    .map((t) => new Date(t))

  if (uniqueDays.length === 0) {
    await prisma.workoutStreak.upsert({
      where: { userId },
      create: { userId, currentStreak: 0, longestStreak: 0, lastWorkoutDate: null },
      update: { currentStreak: 0, longestStreak: 0, lastWorkoutDate: null },
    })
    return { currentStreak: 0, longestStreak: 0, lastWorkoutDate: null }
  }

  // Longest streak: scan the sorted list, count consecutive days.
  let longest = 1
  let run = 1
  for (let i = 1; i < uniqueDays.length; i++) {
    if (diffDays(uniqueDays[i], uniqueDays[i - 1]) === 1) {
      run += 1
      if (run > longest) longest = run
    } else {
      run = 1
    }
  }

  // Current streak: count consecutive days ending today (or yesterday — a
  // user finishing a workout late at night should still see the day count
  // until tomorrow). If the gap from the last workout day to today is more
  // than 1 day, the streak has lapsed.
  const today = dayStart(new Date())
  const lastDay = uniqueDays[uniqueDays.length - 1]
  const gapToToday = diffDays(today, lastDay)

  let current = 0
  if (gapToToday <= 1) {
    current = 1
    for (let i = uniqueDays.length - 2; i >= 0; i--) {
      if (diffDays(uniqueDays[i + 1], uniqueDays[i]) === 1) {
        current += 1
      } else {
        break
      }
    }
  }

  await prisma.workoutStreak.upsert({
    where: { userId },
    create: {
      userId,
      currentStreak: current,
      longestStreak: Math.max(longest, current),
      lastWorkoutDate: lastDay,
    },
    update: {
      currentStreak: current,
      longestStreak: Math.max(longest, current),
      lastWorkoutDate: lastDay,
    },
  })

  return {
    currentStreak: current,
    longestStreak: Math.max(longest, current),
    lastWorkoutDate: lastDay,
  }
}

export interface DailyActivity {
  /** ISO date YYYY-MM-DD (UTC day boundary). */
  date: string
  workoutCount: number
  /** Sum of (sets × reps × weightKg) across gym exercises for the day. */
  gymVolumeKg: number
  /** Sum of cardio durations in minutes for the day. */
  cardioMinutes: number
  /** Workout types present (deduped). */
  types: Array<"GYM" | "SWIMMING" | "RUNNING" | "CYCLING">
}

/**
 * Return per-day activity in [from, to] inclusive (UTC day boundaries).
 * Days with no workouts are NOT returned — caller fills gaps.
 */
export async function getDailyActivity(
  userId: string,
  from: Date,
  to: Date
): Promise<DailyActivity[]> {
  const workouts = await prisma.workout.findMany({
    where: {
      userId,
      deletedAt: null,
      date: { gte: from, lte: to },
    },
    include: {
      exercises: {
        select: { sets: true, reps: true, weight: true, weightUnit: true },
      },
    },
    orderBy: { date: "asc" },
  })

  const map = new Map<string, DailyActivity>()
  for (const w of workouts) {
    const key = dayStart(w.date).toISOString().slice(0, 10)
    const existing = map.get(key) ?? {
      date: key,
      workoutCount: 0,
      gymVolumeKg: 0,
      cardioMinutes: 0,
      types: [],
    }
    existing.workoutCount += 1
    if (w.type === "GYM") {
      for (const ex of w.exercises) {
        existing.gymVolumeKg += ex.sets * ex.reps * toKg(ex.weight, ex.weightUnit)
      }
    } else {
      existing.cardioMinutes += w.duration ?? 0
    }
    if (!existing.types.includes(w.type)) existing.types.push(w.type)
    map.set(key, existing)
  }

  return Array.from(map.values()).map((d) => ({
    ...d,
    gymVolumeKg: Math.round(d.gymVolumeKg),
  }))
}

/**
 * Helper for the heatmap UI: classify a day's gym volume into 0-4 intensity
 * buckets matching the GitHub contribution graph colors.
 */
export function volumeIntensity(volumeKg: number, hasCardioOnly: boolean): 0 | 1 | 2 | 3 | 4 {
  if (volumeKg <= 0 && !hasCardioOnly) return 0
  if (volumeKg <= 0 && hasCardioOnly) return 1
  if (volumeKg < 1500) return 1
  if (volumeKg < 3500) return 2
  if (volumeKg < 6000) return 3
  return 4
}
