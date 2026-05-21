import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { id } = await params

    const existing = await prisma.waterIntake.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing || existing.userId !== userId) {
      return NextResponse.json(
        { error: "Not found", code: "not_found" },
        { status: 404 }
      )
    }

    await prisma.waterIntake.delete({ where: { id } })
    return new NextResponse(null, { status: 204 })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
