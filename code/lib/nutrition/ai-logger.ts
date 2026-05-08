/**
 * AI-driven meal logging pipeline (D2).
 *
 * Flow:
 *   1) Client posts photo / voice / text → server inserts MealAiLog (PENDING)
 *      and synchronously fires the configured n8n webhook with the user's
 *      decrypted API key. n8n is expected to call the vision/LLM provider
 *      and return JSON of detected foods.
 *   2) On success the row is updated to PROCESSED + aiResponse JSON.
 *      On failure it's marked FAILED with errorMessage. Either way a row
 *      always lands in the table so the polling endpoint can surface state.
 *   3) Client polls `GET /api/nutrition/ai-log/[id]` and renders suggestions
 *      via AiSuggestionsReview. After the user edits and saves a Meal the
 *      caller patches `mealId` to close the loop (audit trail).
 *
 * Webhook wire format (POST):
 *   {
 *     logId, userId, inputType, inputText?, inputDataUrl?,
 *     apiKey, provider
 *   }
 * Expected response shape (any of):
 *   { foods: [{ name, quantity, unit, calories, protein, carbs, fats }] }
 *   { items: [...] }     // tolerated alias
 *   { foodItems: [...] } // tolerated alias
 *
 * The webhook URL itself is `${N8N_BASE_URL}/webhook/ai-meal-logger`.
 * If unset or unreachable the log is marked FAILED and the user sees a
 * descriptive error in the UI rather than the request hanging.
 */

import axios from "axios"
import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db/prisma"
import { getUserAICredential } from "@/lib/ai/credentials"
import type { AIProvider } from "@/lib/ai/types"

export type AiLogInputType = "PHOTO" | "VOICE" | "TEXT"

const WEBHOOK_PATH = "/webhook/ai-meal-logger"
const WEBHOOK_TIMEOUT_MS = 60_000

export interface ParsedFoodItem {
  name: string
  quantity: number
  unit: string
  calories: number | null
  protein: number | null
  carbs: number | null
  fats: number | null
}

export interface ParsedAiResponse {
  foods: ParsedFoodItem[]
  notes?: string
}

export interface CreateAiLogParams {
  userId: string
  inputType: AiLogInputType
  inputText?: string
  /** Base64 data URL of the captured photo / audio. We store a placeholder, not the bytes. */
  inputDataUrl?: string
  preferredProvider?: AIProvider
}

/** Result of `createAiLog`. The caller (route handler) fires `processAiLog` next. */
export interface CreateAiLogResult {
  logId: string
  status: "PENDING" | "FAILED"
  errorMessage?: string
  /** Set when a credential was found; required for `processAiLog`. */
  payload?: {
    apiKey: string
    provider: AIProvider
    inputType: AiLogInputType
    inputText?: string
    inputDataUrl?: string
  }
}

/**
 * Insert a MealAiLog and resolve the user's AI credential. If the user has no
 * active credential we still create a row (status=FAILED) so the client gets
 * feedback through the same polling endpoint.
 */
export async function createAiLog(params: CreateAiLogParams): Promise<CreateAiLogResult> {
  const credential = await getUserAICredential(params.userId, params.preferredProvider)

  if (!credential) {
    const log = await prisma.mealAiLog.create({
      data: {
        userId: params.userId,
        inputType: params.inputType,
        inputUrl: params.inputDataUrl ? "[redacted]" : null,
        inputText: params.inputText ?? null,
        aiProvider: params.preferredProvider ?? "UNKNOWN",
        status: "FAILED",
        errorMessage:
          "No tienes credenciales de AI activas. Añade una en Ajustes → AI antes de usar el logging por foto/voz/texto.",
        processedAt: new Date(),
      },
    })
    return { logId: log.id, status: "FAILED", errorMessage: log.errorMessage ?? undefined }
  }

  const log = await prisma.mealAiLog.create({
    data: {
      userId: params.userId,
      inputType: params.inputType,
      inputUrl: params.inputDataUrl ? "[redacted]" : null,
      inputText: params.inputText ?? null,
      aiProvider: credential.provider,
      status: "PENDING",
    },
  })

  return {
    logId: log.id,
    status: "PENDING",
    payload: {
      apiKey: credential.apiKey,
      provider: credential.provider,
      inputType: params.inputType,
      inputText: params.inputText,
      inputDataUrl: params.inputDataUrl,
    },
  }
}

/**
 * Drives the n8n call and writes the result back to the row. Errors are
 * captured into `status=FAILED` so the polling endpoint can surface them.
 * Safe to call without `await` — failures are written to the DB, not thrown.
 */
export async function processAiLog(
  logId: string,
  payload: NonNullable<CreateAiLogResult["payload"]>,
): Promise<void> {
  const baseUrl = process.env.N8N_BASE_URL
  if (!baseUrl) {
    await markFailed(logId, "N8N_BASE_URL no está configurado en el servidor.")
    return
  }

  const webhookUrl = `${baseUrl.replace(/\/$/, "")}${WEBHOOK_PATH}`

  try {
    const response = await axios.post(
      webhookUrl,
      {
        logId,
        inputType: payload.inputType,
        inputText: payload.inputText,
        inputDataUrl: payload.inputDataUrl,
        apiKey: payload.apiKey,
        provider: payload.provider,
      },
      {
        headers: {
          Authorization: process.env.N8N_API_TOKEN ? `Bearer ${process.env.N8N_API_TOKEN}` : "",
          "Content-Type": "application/json",
        },
        timeout: WEBHOOK_TIMEOUT_MS,
      },
    )

    const parsed = parseAiResponse(response.data)
    if (parsed.foods.length === 0) {
      await markFailed(logId, "La AI no detectó alimentos en la entrada. Intenta una foto más clara o describe la comida con más detalle.")
      return
    }

    await prisma.mealAiLog.update({
      where: { id: logId },
      data: {
        aiResponse: parsed as unknown as Prisma.InputJsonValue,
        status: "PROCESSED",
        processedAt: new Date(),
      },
    })
  } catch (err: unknown) {
    const axiosErr = err as { code?: string; message?: string; response?: { status?: number; data?: unknown } }
    let message = "Error desconocido al procesar la solicitud de AI."
    if (axiosErr.code === "ECONNREFUSED") message = "n8n no está disponible. Verifica que el servicio esté en ejecución."
    else if (axiosErr.code === "ECONNABORTED") message = "La AI tardó demasiado en responder. Intenta de nuevo."
    else if (axiosErr.response?.status === 401) message = "Credenciales rechazadas por n8n."
    else if (axiosErr.response?.status === 404) message = "El webhook 'ai-meal-logger' no existe en n8n. Importa el flow primero."
    else if (axiosErr.message) message = axiosErr.message

    await markFailed(logId, message)
  }
}

async function markFailed(logId: string, errorMessage: string): Promise<void> {
  try {
    await prisma.mealAiLog.update({
      where: { id: logId },
      data: { status: "FAILED", errorMessage, processedAt: new Date() },
    })
  } catch (err) {
    console.error("[ai-logger] failed to persist FAILED status", err)
  }
}

/**
 * Normalize the n8n response into a strongly-typed shape that the form can
 * consume directly. Tolerates several alias keys (`items`, `foodItems`) and
 * stringly-typed numbers because n8n flows often return strings.
 */
export function parseAiResponse(raw: unknown): ParsedAiResponse {
  const root = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  let foods: unknown = root.foods ?? root.items ?? root.foodItems ?? []
  if (typeof foods === "string") {
    try {
      foods = JSON.parse(foods)
    } catch {
      foods = []
    }
  }
  const list = Array.isArray(foods) ? foods : []

  const sanitized: ParsedFoodItem[] = []
  for (const row of list) {
    const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>
    const name = String(r.name ?? r.food ?? "").trim()
    if (!name) continue

    const qty = Number(r.quantity ?? r.qty ?? r.amount ?? 0)
    const unit = String(r.unit ?? "g").trim() || "g"
    const num = (...keys: string[]): number | null => {
      for (const k of keys) {
        const v = r[k]
        if (v === undefined || v === null || v === "") continue
        const n = Number(v)
        if (Number.isFinite(n)) return n
      }
      return null
    }

    sanitized.push({
      name,
      quantity: Number.isFinite(qty) && qty > 0 ? qty : 100,
      unit,
      calories: num("calories", "kcal"),
      protein: num("protein", "proteins"),
      carbs: num("carbs", "carbohydrates"),
      fats: num("fats", "fat"),
    })
  }

  return {
    foods: sanitized,
    notes: typeof root.notes === "string" ? (root.notes as string) : undefined,
  }
}
