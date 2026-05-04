import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { createAuditLog } from "@/lib/audit/logger"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    await prisma.syncDevice.update({
      where: { id: deviceId },
      data: { revokedAt: new Date(), currentTokenFamily: null },
    })
    await createAuditLog({
      userId,
      action: "LOGOUT",
      metadata: { source: "mobile", deviceId },
    })
    return NextResponse.json({ success: true })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
