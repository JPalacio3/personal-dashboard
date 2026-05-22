/**
 * POST /api/mobile/nutrition/diet-plans/apply
 *
 * Wrapper móvil (Bearer JWT) de `POST /api/nutrition/diet-plans/apply`.
 * En una transacción: setea `User.activeDietPlan` y hace upsert del
 * `NutritionGoal` de hoy con el split de macros del plan (preservando las
 * calorías existentes; si no hay goal usa el default del plan).
 *
 * Body:  { plan: DietPlan }
 * Resp.: { success: true, plan, goal: { calories, protein, carbs, fats } }
 *
 * El catálogo de los 7 planes está en `GET /api/mobile/diet-plans/catalog`.
 */

import { NextRequest, NextResponse } from "next/server"

import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { createAuditLog } from "@/lib/audit/logger"
import { ApplyDietPlanRequest } from "@/lib/validations/mobile-nutrition"
import { applyDietPlan } from "@/lib/nutrition/diet-plans"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const body = await req.json().catch(() => null)
    const parsed = ApplyDietPlanRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    try {
      const grams = await applyDietPlan(userId, parsed.data.plan)

      await createAuditLog({
        userId,
        action: "DIET_PLAN_APPLIED",
        metadata: { plan: parsed.data.plan, ...grams, source: "mobile" },
      })

      return NextResponse.json({ success: true, plan: parsed.data.plan, goal: grams })
    } catch (err) {
      console.error("[mobile/diet-plans/apply] POST failed", err)
      return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
