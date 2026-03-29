import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth/utils"
import { loadWorkoutTemplate } from "@/lib/templates/workout-queries"

/**
 * GET /api/templates/workouts/[id]/load
 * Load workout template for pre-filling workout form
 * Returns gym exercises or cardio target depending on template type
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params

    if (!id) {
      return NextResponse.json(
        { error: "Template ID is required" },
        { status: 400 }
      )
    }

    const workoutData = await loadWorkoutTemplate(id, user.id)

    return NextResponse.json({
      data: workoutData,
      message: "Template loaded successfully"
    })

  } catch (error: unknown) {
    console.error("GET /api/templates/workouts/[id]/load error:", error)
    const message = error instanceof Error ? error.message : 'Unknown error'

    if (message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (message.includes("not found") || message.includes("access denied")) {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    return NextResponse.json({ error: message || "Failed to load template" }, { status: 500 })
  }
}
