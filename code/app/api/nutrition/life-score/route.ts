/**
 * GET /api/nutrition/life-score
 *
 * Query params:
 *   - history: number (default 0). When > 0, returns the last N weekly scores
 *     (most recent last). Otherwise returns only the current week.
 *
 * Returns: { current: WeeklyLifeScore, history?: WeeklyLifeScore[] }
 */

import { NextRequest, NextResponse } from "next/server"

import { requireAuth } from "@/lib/auth/utils"
import { computeWeeklyScore, getLifeScoreHistory } from "@/lib/nutrition/life-score"

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()
    const historyParam = parseInt(request.nextUrl.searchParams.get("history") ?? "0", 10)
    const historyWeeks = Number.isFinite(historyParam) && historyParam > 0
      ? Math.min(historyParam, 26)
      : 0

    const current = await computeWeeklyScore(user.id)
    if (historyWeeks > 0) {
      const history = await getLifeScoreHistory(user.id, historyWeeks)
      return NextResponse.json({ current, history })
    }
    return NextResponse.json({ current })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[life-score] GET failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
