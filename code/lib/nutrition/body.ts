/**
 * Body composition helpers. Measurements are stored as point-in-time rows
 * (one per measurement event) so we can chart trends. BMI is derived from
 * the latest weight + the user's height (which lives on User).
 */

import { prisma } from "@/lib/db/prisma"
import type { Prisma } from "@prisma/client"

export interface BodyMeasurementInput {
  date?: Date
  weightKg?: number | null
  bodyFatPercent?: number | null
  waistCm?: number | null
  hipCm?: number | null
  chestCm?: number | null
  armCm?: number | null
  thighCm?: number | null
  neckCm?: number | null
  restingHeartRate?: number | null
  notes?: string | null
}

export async function addMeasurement(userId: string, input: BodyMeasurementInput) {
  const data: Prisma.BodyMeasurementCreateInput = {
    user: { connect: { id: userId } },
    date: input.date ?? new Date(),
    weightKg: input.weightKg ?? null,
    bodyFatPercent: input.bodyFatPercent ?? null,
    waistCm: input.waistCm ?? null,
    hipCm: input.hipCm ?? null,
    chestCm: input.chestCm ?? null,
    armCm: input.armCm ?? null,
    thighCm: input.thighCm ?? null,
    neckCm: input.neckCm ?? null,
    restingHeartRate: input.restingHeartRate ?? null,
    notes: input.notes ?? null,
  }
  return prisma.bodyMeasurement.create({ data })
}

export async function deleteMeasurement(userId: string, id: string): Promise<boolean> {
  const result = await prisma.bodyMeasurement.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  })
  return result.count > 0
}

export async function getLatestMeasurement(userId: string) {
  return prisma.bodyMeasurement.findFirst({
    where: { userId, deletedAt: null },
    orderBy: { date: "desc" },
  })
}

export async function getMeasurements(userId: string, limit: number = 90) {
  return prisma.bodyMeasurement.findMany({
    where: { userId, deletedAt: null },
    orderBy: { date: "desc" },
    take: limit,
  })
}

/**
 * Standard BMI: weight in kg ÷ (height in m)². Returns null if either input
 * is missing or unreasonable so the UI can show "—" instead of NaN.
 */
export function getBmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!weightKg || !heightCm) return null
  if (heightCm <= 0) return null
  const heightM = heightCm / 100
  const bmi = weightKg / (heightM * heightM)
  if (!Number.isFinite(bmi) || bmi <= 0) return null
  return Math.round(bmi * 10) / 10
}

export interface BmiBand {
  label: string
  color: string
}

export function classifyBmi(bmi: number | null): BmiBand | null {
  if (bmi === null) return null
  if (bmi < 18.5) return { label: "Bajo peso", color: "text-blue-500" }
  if (bmi < 25) return { label: "Saludable", color: "text-emerald-500" }
  if (bmi < 30) return { label: "Sobrepeso", color: "text-amber-500" }
  return { label: "Obesidad", color: "text-rose-500" }
}
