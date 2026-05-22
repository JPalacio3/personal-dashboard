/**
 * POST /api/mobile/nutrition/ai-log
 *
 * Wrapper móvil (Bearer JWT) de `POST /api/nutrition/ai-log`. Misma lógica de
 * negocio (`lib/nutrition/ai-logger`), solo cambia la autenticación.
 *
 * Body JSON:
 *   { inputType: "PHOTO"|"VOICE"|"TEXT", inputText?, inputDataUrl?, provider? }
 *   - TEXT requiere `inputText`; PHOTO/VOICE requieren `inputDataUrl`
 *     (data URL base64, límite ~6MB).
 *
 * Respuesta:
 *   202 + { id, status: "PENDING", errorMessage? }  → arrancó; polear el GET.
 *   200 + { id, status: "FAILED", errorMessage }    → fallo esperado (p.ej. sin
 *                                                      credencial AI activa).
 * El cliente polea `GET /api/mobile/nutrition/ai-log/{id}` cada 1.5–2s.
 */

import { NextRequest, NextResponse } from "next/server"

import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { createAuditLog } from "@/lib/audit/logger"
import { CreateAiLogRequest } from "@/lib/validations/mobile-nutrition"
import {
  createAiLog,
  processAiLog,
  type AiLogInputType,
} from "@/lib/nutrition/ai-logger"
import type { AIProvider } from "@/lib/ai/types"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const body = await req.json().catch(() => null)
    const parsed = CreateAiLogRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { inputType, inputText, inputDataUrl, provider } = parsed.data

    try {
      const created = await createAiLog({
        userId,
        inputType: inputType as AiLogInputType,
        inputText,
        inputDataUrl,
        preferredProvider: provider as AIProvider | undefined,
      })

      await createAuditLog({
        userId,
        action: "AI_MEAL_LOG_REQUESTED",
        metadata: { logId: created.logId, inputType, status: created.status, source: "mobile" },
      })

      if (created.status === "PENDING" && created.payload) {
        // Disparo async; los fallos se persisten en la fila y se ven al polear.
        void processAiLog(created.logId, created.payload).catch((err) =>
          console.error("[mobile/ai-log] processAiLog rejected", err)
        )
      }

      return NextResponse.json(
        { id: created.logId, status: created.status, errorMessage: created.errorMessage },
        { status: created.status === "FAILED" ? 200 : 202 }
      )
    } catch (err) {
      console.error("[mobile/ai-log] POST failed", err)
      return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
