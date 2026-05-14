/**
 * POST /api/nutrition/diet-plans/apply
 *
 * Body: { plan: DietPlan }
 *
 * Flips `User.activeDietPlan` and writes today's NutritionGoal with the
 * plan's macro split (preserving any existing calorie target). Audited.
 */

import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { requireAuth } from "@/lib/auth/utils"
import { createAuditLog } from "@/lib/audit/logger"
import { applyDietPlan } from "@/lib/nutrition/diet-plans"

const BodySchema = z.object({
  plan: z.enum([
    "BALANCED",
    "KETO",
    "MEDITERRANEAN",
    "HIGH_PROTEIN",
    "LOW_CARB",
    "VEGAN",
    "VEGETARIAN",
    "CUSTOM",
  ]),
})

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await request.json().catch(() => null)
    const parsed = BodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Plan inválido" },
        { status: 400 },
      )
    }

    const grams = await applyDietPlan(user.id, parsed.data.plan)

    await createAuditLog({
      userId: user.id,
      action: "DIET_PLAN_APPLIED",
      metadata: { plan: parsed.data.plan, ...grams },
    })

    return NextResponse.json({ success: true, plan: parsed.data.plan, goal: grams })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[diet-plans/apply] POST failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
