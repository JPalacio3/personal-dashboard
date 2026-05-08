/**
 * GET /api/nutrition/ai-log/[id]
 *
 * Polling endpoint for an AI meal log. Returns:
 *   { id, status, foods?, notes?, errorMessage?, processedAt? }
 *
 * Status values: PENDING | PROCESSED | FAILED. Clients should poll every
 * 1.5–2s while PENDING.
 */

import { NextRequest, NextResponse } from "next/server"

import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import type { ParsedAiResponse } from "@/lib/nutrition/ai-logger"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth()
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

    if (log.userId !== user.id) {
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
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : ""
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[ai-log] GET failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
