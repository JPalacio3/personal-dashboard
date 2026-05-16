import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import {
  NOTIFICATION_KINDS,
  UpdateNotificationPreferencesRequest,
} from "@/lib/validations/mobile-notifications"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

/**
 * Devuelve los 9 toggles del usuario. Las filas ausentes en
 * `notification_preferences` se materializan como `pushEnabled: true`
 * (modelo opt-out): el cliente siempre recibe el set completo.
 */
async function buildPreferences(userId: string) {
  const rows = await prisma.notificationPreference.findMany({
    where: { userId },
    select: { kind: true, pushEnabled: true, updatedAt: true },
  })
  const byKind = new Map(rows.map((r) => [r.kind, r.pushEnabled]))
  const preferences = NOTIFICATION_KINDS.map((kind) => ({
    kind,
    pushEnabled: byKind.get(kind) ?? true,
  }))
  const maxUpdated = rows.reduce(
    (max, r) => Math.max(max, r.updatedAt.getTime()),
    0
  )
  return { preferences, maxUpdated }
}

/**
 * GET /api/mobile/notifications/preferences
 * Lista los toggles de notificación. Usa ETag/304 — mismo patrón que
 * /api/mobile/catalog.
 */
export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { preferences, maxUpdated } = await buildPreferences(userId)
    const etag = `"${createHash("sha1")
      .update(maxUpdated.toString())
      .digest("hex")}"`

    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      })
    }

    return NextResponse.json(
      { etag, preferences },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}

/**
 * PUT /api/mobile/notifications/preferences
 * Actualiza un subconjunto de toggles (upsert por `kind`). Los `kind` no
 * incluidos en el body quedan intactos. Devuelve el set completo actualizado.
 */
export async function PUT(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const body = await req.json().catch(() => null)
    const parsed = UpdateNotificationPreferencesRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    await prisma.$transaction(
      parsed.data.preferences.map((pref) =>
        prisma.notificationPreference.upsert({
          where: { userId_kind: { userId, kind: pref.kind } },
          create: { userId, kind: pref.kind, pushEnabled: pref.pushEnabled },
          update: { pushEnabled: pref.pushEnabled },
        })
      )
    )

    const { preferences, maxUpdated } = await buildPreferences(userId)
    const etag = `"${createHash("sha1")
      .update(maxUpdated.toString())
      .digest("hex")}"`

    return NextResponse.json(
      { etag, preferences },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
