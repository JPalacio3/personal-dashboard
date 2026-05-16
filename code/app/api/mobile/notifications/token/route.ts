import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { RegisterFcmTokenRequest } from "@/lib/validations/mobile-notifications"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

/**
 * PUT /api/mobile/notifications/token
 * Registra o actualiza (rotación) el FCM registration token del dispositivo
 * actual. Idempotente. El dispositivo se identifica por el `deviceId` del JWT.
 */
export async function PUT(req: NextRequest) {
  return handleMobileAuth(req, async ({ deviceId }) => {
    const body = await req.json().catch(() => null)
    const parsed = RegisterFcmTokenRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await prisma.syncDevice.update({
      where: { id: deviceId },
      data: {
        fcmToken: parsed.data.fcmToken,
        fcmTokenUpdatedAt: new Date(),
      },
    })

    return NextResponse.json({ success: true })
  })
}

/**
 * DELETE /api/mobile/notifications/token
 * Elimina el FCM token del dispositivo actual (el usuario apagó las
 * notificaciones sin cerrar sesión). Idempotente. En el logout normal no hace
 * falta llamarlo: `SyncDevice.revokedAt` ya excluye al dispositivo del push.
 */
export async function DELETE(req: NextRequest) {
  return handleMobileAuth(req, async ({ deviceId }) => {
    await prisma.syncDevice.update({
      where: { id: deviceId },
      data: { fcmToken: null, fcmTokenUpdatedAt: new Date() },
    })

    return NextResponse.json({ success: true })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
