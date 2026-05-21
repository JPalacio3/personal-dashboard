import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { UpdateWaterGoalRequest } from "@/lib/validations/mobile-water"

function dtoOf(row: {
  id: string
  userId: string
  dailyGoalMl: number
  reminderIntervalHours: number
  updatedAt: Date
}) {
  return {
    id: row.id,
    userId: row.userId,
    dailyGoalMl: row.dailyGoalMl,
    reminderIntervalHours: row.reminderIntervalHours,
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const row = await prisma.waterGoal.findUnique({ where: { userId } })
    return NextResponse.json({ item: row ? dtoOf(row) : null })
  })
}

export async function PUT(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const body = await req.json().catch(() => null)
    const parsed = UpdateWaterGoalRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const row = await prisma.waterGoal.upsert({
      where: { userId },
      create: {
        userId,
        dailyGoalMl: parsed.data.dailyGoalMl,
        reminderIntervalHours: parsed.data.reminderIntervalHours,
      },
      update: {
        dailyGoalMl: parsed.data.dailyGoalMl,
        reminderIntervalHours: parsed.data.reminderIntervalHours,
      },
    })

    return NextResponse.json({ item: dtoOf(row) })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
