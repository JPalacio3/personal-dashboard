/**
 * Water tracking helpers. We store per-dose rows so the user can log multiple
 * intakes per day (250ml, 500ml…) and the timeline is preserved. Day totals
 * are computed with a sum aggregate, not denormalized.
 */

import { prisma } from "@/lib/db/prisma"

const ONE_DAY_MS = 24 * 60 * 60 * 1000

/**
 * Truncate a Date to the start of its UTC day. We use UTC so the chart
 * grouping doesn't drift across DST.
 */
function dayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export async function addWaterIntake(
  userId: string,
  amountMl: number,
  source: string = "manual",
  date: Date = new Date()
): Promise<{ id: string; amountMl: number; date: Date }> {
  if (amountMl <= 0 || amountMl > 5000) {
    throw new Error("amountMl must be between 1 and 5000")
  }
  const intake = await prisma.waterIntake.create({
    data: { userId, amountMl, source, date },
    select: { id: true, amountMl: true, date: true },
  })
  return intake
}

export async function deleteWaterIntake(userId: string, id: string): Promise<boolean> {
  const result = await prisma.waterIntake.deleteMany({ where: { id, userId } })
  return result.count > 0
}

export async function getDailyTotal(userId: string, date: Date = new Date()): Promise<number> {
  const start = dayStart(date)
  const end = new Date(start.getTime() + ONE_DAY_MS)
  const result = await prisma.waterIntake.aggregate({
    where: { userId, date: { gte: start, lt: end } },
    _sum: { amountMl: true },
  })
  return result._sum.amountMl ?? 0
}

export interface DailyWaterTotal {
  /** ISO YYYY-MM-DD */
  date: string
  totalMl: number
}

/**
 * Last `days` days inclusive of today. Days with no intake are returned as 0
 * so the chart doesn't have gaps.
 */
export async function getDailyHistory(
  userId: string,
  days: number = 7
): Promise<DailyWaterTotal[]> {
  const today = dayStart(new Date())
  const start = new Date(today.getTime() - (days - 1) * ONE_DAY_MS)
  const end = new Date(today.getTime() + ONE_DAY_MS)

  const intakes = await prisma.waterIntake.findMany({
    where: { userId, date: { gte: start, lt: end } },
    select: { date: true, amountMl: true },
  })

  const map = new Map<string, number>()
  for (const i of intakes) {
    const key = dayStart(i.date).toISOString().slice(0, 10)
    map.set(key, (map.get(key) ?? 0) + i.amountMl)
  }

  const out: DailyWaterTotal[] = []
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * ONE_DAY_MS)
    const key = d.toISOString().slice(0, 10)
    out.push({ date: key, totalMl: map.get(key) ?? 0 })
  }
  return out
}

export async function getWeeklyAvg(userId: string): Promise<number> {
  const history = await getDailyHistory(userId, 7)
  const total = history.reduce((sum, d) => sum + d.totalMl, 0)
  return Math.round(total / history.length)
}

export async function getOrCreateWaterGoal(userId: string) {
  const existing = await prisma.waterGoal.findUnique({ where: { userId } })
  if (existing) return existing
  return prisma.waterGoal.create({ data: { userId } })
}

export async function updateWaterGoal(
  userId: string,
  data: { dailyGoalMl?: number; reminderIntervalHours?: number }
) {
  if (data.dailyGoalMl !== undefined && (data.dailyGoalMl < 250 || data.dailyGoalMl > 10_000)) {
    throw new Error("dailyGoalMl must be between 250 and 10000")
  }
  if (
    data.reminderIntervalHours !== undefined &&
    (data.reminderIntervalHours < 1 || data.reminderIntervalHours > 12)
  ) {
    throw new Error("reminderIntervalHours must be between 1 and 12")
  }
  return prisma.waterGoal.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  })
}
