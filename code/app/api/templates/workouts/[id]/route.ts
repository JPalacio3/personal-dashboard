import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth/utils"
import {
  getWorkoutTemplateById,
  updateWorkoutTemplate,
  updateCardioWorkoutTemplate,
  deleteWorkoutTemplate
} from "@/lib/templates/workout-queries"
import {
  UpdateWorkoutTemplateSchema,
  UpdateCardioWorkoutTemplateSchema
} from "@/lib/validations/templates"

/**
 * GET /api/templates/workouts/[id]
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

    const template = await getWorkoutTemplateById(id, user.id)
    return NextResponse.json({ template })

  } catch (error: unknown) {
    console.error("GET /api/templates/workouts/[id] error:", error)
    const message = error instanceof Error ? error.message : 'Unknown error'

    if (message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (message.includes("not found") || message.includes("access denied")) {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    return NextResponse.json({ error: message || "Failed to fetch template" }, { status: 500 })
  }
}

/**
 * PUT /api/templates/workouts/[id]
 * Body: UpdateWorkoutTemplateInput (gym) or UpdateCardioWorkoutTemplateInput (cardio)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    const body = await request.json()

    if (!id) {
      return NextResponse.json(
        { error: "Template ID is required" },
        { status: 400 }
      )
    }

    const type = body.type || "GYM"

    if (type === "GYM") {
      const result = UpdateWorkoutTemplateSchema.safeParse(body)
      if (!result.success) {
        return NextResponse.json(
          { error: "Validation failed", details: result.error.issues },
          { status: 400 }
        )
      }
      const template = await updateWorkoutTemplate(id, user.id, result.data)
      return NextResponse.json({ template, message: "Template updated successfully" })
    }

    // Cardio types
    const result = UpdateCardioWorkoutTemplateSchema.safeParse(body)
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.issues },
        { status: 400 }
      )
    }
    const template = await updateCardioWorkoutTemplate(id, user.id, result.data)
    return NextResponse.json({ template, message: "Template updated successfully" })

  } catch (error: unknown) {
    console.error("PUT /api/templates/workouts/[id] error:", error)
    const message = error instanceof Error ? error.message : 'Unknown error'

    if (message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (message.includes("not found") || message.includes("access denied")) {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    return NextResponse.json({ error: message || "Failed to update template" }, { status: 500 })
  }
}

/**
 * DELETE /api/templates/workouts/[id]
 */
export async function DELETE(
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

    await deleteWorkoutTemplate(id, user.id)
    return NextResponse.json({ message: "Workout template deleted successfully" })

  } catch (error: unknown) {
    console.error("DELETE /api/templates/workouts/[id] error:", error)
    const message = error instanceof Error ? error.message : 'Unknown error'

    if (message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (message.includes("not found") || message.includes("access denied")) {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    return NextResponse.json({ error: message || "Failed to delete template" }, { status: 500 })
  }
}
