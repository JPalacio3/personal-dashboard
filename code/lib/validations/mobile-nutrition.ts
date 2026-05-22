import { z } from "zod"

/**
 * Validaciones para las rutas móviles de nutrición AI (M5).
 * Mismas reglas de negocio que las rutas web `/api/nutrition/*`; el contrato
 * solo cambia en transporte (Bearer JWT en vez de cookie de sesión).
 */

const PROVIDERS = ["GEMINI", "OPENAI", "CLAUDE", "HUGGINGFACE"] as const

export const CreateAiLogRequest = z
  .object({
    inputType: z.enum(["PHOTO", "VOICE", "TEXT"]),
    inputText: z.string().trim().min(1).max(2000).optional(),
    // Data URL base64 de la foto/audio capturado. Límite ~6MB (cuerpo JSON).
    inputDataUrl: z
      .string()
      .regex(/^data:[\w/+.-]+;base64,/, "inputDataUrl debe ser un data URL base64")
      .optional(),
    provider: z.enum(PROVIDERS).optional(),
  })
  .refine((v) => (v.inputType === "TEXT" ? !!v.inputText : !!v.inputDataUrl), {
    message: "TEXT requiere inputText; PHOTO/VOICE requieren inputDataUrl.",
    path: ["inputType"],
  })
export type CreateAiLogRequest = z.infer<typeof CreateAiLogRequest>

export const LifeScoreQuery = z.object({
  // Nº de semanas de historial (0 = solo la semana actual). Máx 26.
  history: z.coerce.number().int().min(0).max(26).optional().default(0),
})
export type LifeScoreQuery = z.infer<typeof LifeScoreQuery>

export const ApplyDietPlanRequest = z.object({
  plan: z.enum([
    "BALANCED",
    "KETO",
    "MEDITERRANEAN",
    "HIGH_PROTEIN",
    "LOW_CARB",
    "VEGAN",
    "VEGETARIAN",
    "CUSTOM",
  ]),
})
export type ApplyDietPlanRequest = z.infer<typeof ApplyDietPlanRequest>
