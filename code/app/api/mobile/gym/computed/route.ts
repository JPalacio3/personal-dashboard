/**
 * GET /api/mobile/gym/computed
 *
 * Snapshot read-only de las entidades de gym que el backend computa y que el
 * cliente NO debe escribir: records de 1RM, racha de entrenamiento, splits de
 * cardio y zonas de FC.
 *
 * Estas tablas no entran en el sync incremental (`/sync/pull|push`) porque no
 * tienen `updatedAt`/`deletedAt` y son derivadas. El cliente llama este endpoint
 * y **reemplaza** su copia local (no hace merge). Es snapshot completo.
 *
 * Respuesta:
 *   {
 *     serverTime: number,           // epoch ms
 *     oneRmRecords: OneRmRecordDTO[],
 *     workoutStreak: WorkoutStreakDTO | null,
 *     cardioSplits: CardioSplitDTO[],
 *     heartRateZones: HeartRateZoneDTO[]
 *   }
 */

import { NextRequest, NextResponse } from "next/server"

import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    // Splits y zonas se scopean por la cadena session → workout → userId.
    const cardioScope = { session: { workout: { userId } } }

    const [oneRmRecords, workoutStreak, cardioSplits, heartRateZones] =
      await Promise.all([
        prisma.oneRmRecord.findMany({
          where: { userId },
          orderBy: [{ achievedAt: "desc" }],
        }),
        prisma.workoutStreak.findUnique({ where: { userId } }),
        prisma.cardioSplit.findMany({
          where: cardioScope,
          orderBy: [{ sessionId: "asc" }, { splitNumber: "asc" }],
        }),
        prisma.cardioHeartRateZone.findMany({
          where: cardioScope,
          orderBy: [{ sessionId: "asc" }, { zone: "asc" }],
        }),
      ])

    return NextResponse.json({
      serverTime: Date.now(),
      oneRmRecords: oneRmRecords.map((r) => ({
        id: r.id,
        exerciseTypeId: r.exerciseTypeId,
        value: r.value,
        formula: r.formula,
        achievedAt: r.achievedAt.toISOString(),
        sourceExerciseId: r.sourceExerciseId,
        createdAt: r.createdAt.toISOString(),
      })),
      workoutStreak: workoutStreak
        ? {
            id: workoutStreak.id,
            currentStreak: workoutStreak.currentStreak,
            longestStreak: workoutStreak.longestStreak,
            lastWorkoutDate: workoutStreak.lastWorkoutDate?.toISOString() ?? null,
            updatedAt: workoutStreak.updatedAt.toISOString(),
          }
        : null,
      cardioSplits: cardioSplits.map((s) => ({
        id: s.id,
        sessionId: s.sessionId,
        splitNumber: s.splitNumber,
        distance: s.distance,
        duration: s.duration,
        pace: s.pace,
        avgHeartRate: s.avgHeartRate,
        elevationGain: s.elevationGain,
        createdAt: s.createdAt.toISOString(),
      })),
      heartRateZones: heartRateZones.map((z) => ({
        id: z.id,
        sessionId: z.sessionId,
        zone: z.zone,
        durationSeconds: z.durationSeconds,
        percentageInZone: z.percentageInZone,
      })),
    })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
