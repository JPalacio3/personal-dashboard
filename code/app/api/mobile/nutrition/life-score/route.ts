/**
 * GET /api/mobile/nutrition/life-score?history=12
 *
 * Wrapper móvil (Bearer JWT) de `GET /api/nutrition/life-score`. El score se
 * computa en backend; el cliente solo lee.
 *
 * Query:
 *   - history: nº de semanas de historial (0 = solo semana actual, máx 26).
 *
 * Respuesta:
 *   { current: WeeklyLifeScore, history?: WeeklyLifeScore[] }
 *   WeeklyLifeScore = { weekStart, weekEnd (ISO), score 0..100, breakdown }
 */

import { NextRequest, NextResponse } from "next/server"

import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { LifeScoreQuery } from "@/lib/validations/mobile-nutrition"
import { computeWeeklyScore, getLifeScoreHistory } from "@/lib/nutrition/life-score"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { searchParams } = new URL(req.url)
    const parsed = LifeScoreQuery.safeParse({
      history: searchParams.get("history") ?? undefined,
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const historyWeeks = parsed.data.history
    const current = await computeWeeklyScore(userId)
    if (historyWeeks > 0) {
      const history = await getLifeScoreHistory(userId, historyWeeks)
      return NextResponse.json({ current, history })
    }
    return NextResponse.json({ current })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
