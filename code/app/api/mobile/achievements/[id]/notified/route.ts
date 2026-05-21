import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { UpdateNotifiedRequest } from "@/lib/validations/mobile-achievements"

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { id } = await params

    const body = await req.json().catch(() => null)
    const parsed = UpdateNotifiedRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const existing = await prisma.userAchievement.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        { error: "Not found", code: "not_found" },
        { status: 404 }
      )
    }

    const updated = await prisma.userAchievement.update({
      where: { id },
      data: { notified: true },
    })

    return NextResponse.json({
      item: {
        id: updated.id,
        userId: updated.userId,
        achievementId: updated.achievementId,
        unlockedAt: updated.unlockedAt.toISOString(),
        progress: updated.progress,
        metadata: updated.metadata ?? null,
        notified: updated.notified,
      },
    })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
