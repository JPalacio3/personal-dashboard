import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import type { NotificationKind } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import {
  isFcmConfigured,
  sendPush,
  type NotificationModule,
} from "@/lib/notifications/fcm-sender"
import { NotificationKindEnum } from "@/lib/validations/mobile-notifications"

/**
 * POST /api/mobile/notifications/test
 * Envía un push de prueba al dispositivo que hace la petición (su propio
 * `fcmToken`). Para QA del cliente Android (notificación + deeplink) y para un
 * botón "enviar notificación de prueba" en la pantalla de ajustes.
 *
 * No dispara reminders reales ni toca a otros usuarios — solo al dispositivo
 * del JWT.
 */

const TestPushRequest = z.object({
  kind: NotificationKindEnum.optional(),
  entityId: z.string().min(1).max(64).optional(),
})

const MODULE_BY_KIND: Record<NotificationKind, NotificationModule> = {
  WORKOUT_REMINDER: "gym",
  WORKOUT_STREAK_RISK: "gym",
  ACHIEVEMENT_UNLOCKED: "gym",
  MEAL_REMINDER: "nutrition",
  WATER_REMINDER: "nutrition",
  BILL_DUE: "finance",
  INSTALLMENT_DUE: "finance",
  FAMILY_EVENT: "family",
  FAMILY_REMINDER: "family",
}

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ deviceId }) => {
    if (!isFcmConfigured()) {
      return NextResponse.json(
        {
          error: "fcm_not_configured",
          message: "FCM_SERVICE_ACCOUNT_BASE64 no está definida en el servidor",
        },
        { status: 503 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const parsed = TestPushRequest.safeParse(body ?? {})
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    const kind = parsed.data.kind ?? "BILL_DUE"
    const entityId = parsed.data.entityId ?? "test"

    const device = await prisma.syncDevice.findUnique({
      where: { id: deviceId },
      select: { fcmToken: true },
    })
    if (!device?.fcmToken) {
      return NextResponse.json(
        {
          error: "no_fcm_token",
          message:
            "El dispositivo no tiene FCM token — llamar PUT /api/mobile/notifications/token primero",
        },
        { status: 409 }
      )
    }

    const result = await sendPush({
      fcmToken: device.fcmToken,
      kind,
      module: MODULE_BY_KIND[kind],
      entityId,
      title: `Push de prueba — ${kind}`,
      body: "Notificación de prueba enviada desde el backend.",
    })

    if (result.ok) {
      return NextResponse.json({ success: true, messageId: result.messageId })
    }

    if (result.tokenInvalid) {
      await prisma.syncDevice.update({
        where: { id: deviceId },
        data: { fcmToken: null, fcmTokenUpdatedAt: new Date() },
      })
    }
    return NextResponse.json(
      {
        error: "fcm_send_failed",
        status: result.status,
        message: result.error,
        tokenInvalid: result.tokenInvalid,
      },
      { status: 502 }
    )
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
