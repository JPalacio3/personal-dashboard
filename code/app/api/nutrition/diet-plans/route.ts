/**
 * GET /api/nutrition/diet-plans
 *
 * Returns all active diet plan templates plus the user's `activeDietPlan`.
 */

import { NextResponse } from "next/server"

import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"

export async function GET() {
  try {
    const user = await requireAuth()
    const [templates, dbUser] = await Promise.all([
      prisma.dietPlanTemplate.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { activeDietPlan: true },
      }),
    ])
    return NextResponse.json({
      activePlan: dbUser?.activeDietPlan ?? "BALANCED",
      templates,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[diet-plans] GET failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
