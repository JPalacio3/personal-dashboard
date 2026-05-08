/**
 * POST /api/nutrition/ai-log
 *
 * Kicks off an AI meal-logging request. Accepts JSON:
 *   { inputType: "PHOTO"|"VOICE"|"TEXT", inputText?, inputDataUrl?, provider? }
 *
 * Body size: limit ~6MB (base64-encoded photo or short audio). Larger files
 * should be uploaded out of band — out of scope for D2.
 *
 * Returns: { id, status: "PENDING"|"FAILED", errorMessage? }
 * Client polls `GET /api/nutrition/ai-log/[id]` for the resolved foods.
 */

import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { requireAuth } from "@/lib/auth/utils"
import { createAuditLog } from "@/lib/audit/logger"
import {
  createAiLog,
  processAiLog,
  type AiLogInputType,
} from "@/lib/nutrition/ai-logger"

const PROVIDERS = ["GEMINI", "OPENAI", "CLAUDE", "HUGGINGFACE"] as const

const BodySchema = z
  .object({
    inputType: z.enum(["PHOTO", "VOICE", "TEXT"]),
    inputText: z.string().trim().min(1).max(2000).optional(),
    inputDataUrl: z
      .string()
      .regex(/^data:[\w/+.-]+;base64,/, "inputDataUrl debe ser un data URL base64")
      .optional(),
    provider: z.enum(PROVIDERS).optional(),
  })
  .refine(
    (v) => (v.inputType === "TEXT" ? !!v.inputText : !!v.inputDataUrl),
    {
      message: "TEXT requiere inputText; PHOTO/VOICE requieren inputDataUrl.",
      path: ["inputType"],
    },
  )

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth()

    const json = await request.json().catch(() => null)
    const parsed = BodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Body inválido" },
        { status: 400 },
      )
    }

    const { inputType, inputText, inputDataUrl, provider } = parsed.data

    const created = await createAiLog({
      userId: user.id,
      inputType: inputType as AiLogInputType,
      inputText,
      inputDataUrl,
      preferredProvider: provider,
    })

    await createAuditLog({
      userId: user.id,
      action: "AI_MEAL_LOG_REQUESTED",
      metadata: { logId: created.logId, inputType, status: created.status },
    })

    if (created.status === "PENDING" && created.payload) {
      // Fire async; failures are persisted to the row, surfaced via polling.
      void processAiLog(created.logId, created.payload).catch((err) =>
        console.error("[ai-log] processAiLog rejected", err),
      )
    }

    return NextResponse.json(
      {
        id: created.logId,
        status: created.status,
        errorMessage: created.errorMessage,
      },
      { status: created.status === "FAILED" ? 200 : 202 },
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error interno"
    if (
      message === "Unauthorized" ||
      (error as { digest?: string })?.digest?.includes("NEXT_REDIRECT")
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    console.error("[ai-log] POST failed", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
