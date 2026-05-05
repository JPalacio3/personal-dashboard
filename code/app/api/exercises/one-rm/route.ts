/**
 * GET /api/exercises/one-rm
 * Returns 1RM history (chart) and/or leaderboard.
 *
 * Query params:
 *   - exerciseTypeId: optional — if set, returns history for that exercise
 *   - mode: "history" | "leaderboard" (default: "history")
 *   - limit: number (default: 10 for leaderboard, no limit for history)
 */

import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth/utils"
import { getOneRmHistory, getOneRmLeaderboard } from "@/lib/workouts/prs"

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()
    const params = request.nextUrl.searchParams
    const mode = params.get("mode") ?? "history"
    const exerciseTypeId = params.get("exerciseTypeId") || undefined
    const limitParam = params.get("limit")
    const limit = limitParam ? parseInt(limitParam, 10) : undefined

    if (mode === "leaderboard") {
      const rows = await getOneRmLeaderboard(user.id, limit ?? 10)
      return NextResponse.json({ rows, count: rows.length })
    }

    const history = await getOneRmHistory(user.id, { exerciseTypeId, limit })
    return NextResponse.json({
      data: history.map((r) => ({
        id: r.id,
        value: r.value,
        formula: r.formula,
        achievedAt: r.achievedAt.toISOString(),
        exerciseTypeId: r.exerciseTypeId,
        exerciseTypeName: r.exerciseType.name,
        icon: r.exerciseType.icon,
        color: r.exerciseType.color,
      })),
      count: history.length,
    })
  } catch (error: unknown) {
    console.error("GET /api/exercises/one-rm error:", error)
    const message = error instanceof Error ? error.message : ""
    if (message === "Unauthorized" || (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
