/**
 * GET /api/nutrition/goals/today
 *
 * Returns the user's NutritionGoal for today (most recent if multiple),
 * the active diet plan, and the workout-derived calorie adjustment so the
 * client can render "Calorías ajustadas hoy" without an extra round-trip.
 */

import { NextResponse } from "next/server"

import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { getDailyCaloriesAdjustment } from "@/lib/nutrition/fitness-sync"

function startOfDayUtc(date: Date = new Date()): Date {
  const d = new Date(date)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

export async function GET() {
  try {
    const user = await requireAuth()
    const today = startOfDayUtc()

    const [goal, dbUser, adjustment] = await Promise.all([
      prisma.nutritionGoal.findFirst({
        where: { userId: user.id, date: today, deletedAt: null },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { activeDietPlan: true },
      }),
      getDailyCaloriesAdjustment(user.id, today),
    ])

    return NextResponse.json({
      goal: goal
        ? {
            calories: goal.calories,
            protein: goal.protein,
            carbs: goal.carbs,
            fats: goal.fats,
            dietPlan: goal.dietPlan,
          }
        : null,
      activePlan: dbUser?.activeDietPlan ?? "BALANCED",
      adjustment,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[goals/today] GET failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
