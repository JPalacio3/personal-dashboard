/**
 * GET /api/mobile/nutrition/ai-log/{id}
 *
 * Wrapper móvil (Bearer JWT) de `GET /api/nutrition/ai-log/{id}`. Endpoint de
 * polling: el cliente lo consulta cada 1.5–2s mientras `status === "PENDING"`.
 *
 * Respuesta:
 *   { id, status, inputType, provider, foods, notes, errorMessage,
 *     processedAt, createdAt }
 *   `foods`/`notes` son null hasta que status === "PROCESSED".
 */

import { NextRequest, NextResponse } from "next/server"

import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { prisma } from "@/lib/db/prisma"
import type { ParsedAiResponse } from "@/lib/nutrition/ai-logger"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { id } = await context.params

    const log = await prisma.mealAiLog.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        status: true,
        aiResponse: true,
        errorMessage: true,
        processedAt: true,
        createdAt: true,
        inputType: true,
        aiProvider: true,
      },
    })

    if (!log) {
      return NextResponse.json({ error: "Log no encontrado" }, { status: 404 })
    }
    if (log.userId !== userId) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 })
    }

    const parsed = log.aiResponse as unknown as ParsedAiResponse | null

    return NextResponse.json({
      id: log.id,
      status: log.status,
      inputType: log.inputType,
      provider: log.aiProvider,
      foods: parsed?.foods ?? null,
      notes: parsed?.notes ?? null,
      errorMessage: log.errorMessage,
      processedAt: log.processedAt?.toISOString() ?? null,
      createdAt: log.createdAt.toISOString(),
    })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
