import { NextRequest, NextResponse } from "next/server"
import { runReminderDispatch } from "@/lib/notifications/dispatch"

/**
 * POST /api/cron/notifications
 * Cron B2 — evalúa los reminders de todos los módulos (bills, installments,
 * eventos y recordatorios de family) y envía los push FCM correspondientes.
 *
 * Protegido con `CRON_SECRET`. Disparar 1×/día vía n8n o crontab:
 *   curl -X POST $URL/api/cron/notifications -H "Authorization: Bearer $CRON_SECRET"
 *
 * Idempotente dentro del mismo día: `NotificationLog` deduplica por
 * (userId, kind, entityId, sentOn), así que correrlo dos veces no reenvía.
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization")
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const result = await runReminderDispatch()
    return NextResponse.json({
      success: true,
      ...result,
      timestamp: new Date().toISOString(),
    })
  } catch (error: unknown) {
    console.error("Cron notifications error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal error" },
      { status: 500 }
    )
  }
}
