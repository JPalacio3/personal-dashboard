import { z } from "zod"

const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/

export const FiscalProfileSchema = z.object({
  regimes: z
    .array(z.enum([
      "R605_SUELDOS",
      "R612_EMPRESARIAL",
      "R607_ENAJENACION",
      "R606_ARRENDAMIENTO",
      "R614_INTERESES",
      "R611_DIVIDENDOS",
    ]))
    .min(1, "Selecciona al menos un régimen fiscal")
    .max(3, "Máximo 3 regímenes fiscales"),
  fiscalYear: z.coerce.number().int().min(2024).max(2030),
  rfc: z
    .string()
    .regex(RFC_REGEX, "RFC inválido (formato: XAXX010101000)")
    .optional()
    .or(z.literal("")),
  arrendamientoMode: z
    .enum(["BLIND_35", "REAL_EXPENSES"])
    .optional(),
})

export type FiscalProfileInput = z.infer<typeof FiscalProfileSchema>

export const FiscalIncomeSchema = z.object({
  regime: z.enum([
    "R605_SUELDOS",
    "R612_EMPRESARIAL",
    "R607_ENAJENACION",
    "R606_ARRENDAMIENTO",
    "R614_INTERESES",
    "R611_DIVIDENDOS",
  ]),
  source: z.enum(["TRANSACTION", "MANUAL", "ONCHAIN"]).default("MANUAL"),
  transactionId: z.string().optional().or(z.literal("")),
  description: z.string().min(1, "La descripción es requerida").max(200),
  grossAmount: z.coerce.number().positive("El monto debe ser mayor a 0"),
  isrWithheld: z.coerce.number().min(0, "La retención no puede ser negativa").default(0),
  payerName: z.string().max(100).optional().or(z.literal("")),
  payerRfc: z
    .string()
    .regex(RFC_REGEX, "RFC del pagador inválido")
    .optional()
    .or(z.literal("")),
  period: z.coerce.date(),
  date: z.coerce.date().optional(),
})

export type FiscalIncomeInput = z.infer<typeof FiscalIncomeSchema>

export const FiscalDeductionSchema = z.object({
  categoryId: z.string().min(1, "La categoría es requerida"),
  regime: z
    .enum([
      "R605_SUELDOS",
      "R612_EMPRESARIAL",
      "R607_ENAJENACION",
      "R606_ARRENDAMIENTO",
      "R614_INTERESES",
      "R611_DIVIDENDOS",
    ])
    .optional()
    .nullable(),
  description: z.string().min(1, "La descripción es requerida").max(200),
  amount: z.coerce.number().positive("El monto debe ser mayor a 0"),
  receiptNumber: z.string().max(50).optional().or(z.literal("")),
  payeeName: z.string().max(100).optional().or(z.literal("")),
  payeeRfc: z
    .string()
    .regex(RFC_REGEX, "RFC del proveedor inválido")
    .optional()
    .or(z.literal("")),
  period: z.coerce.date(),
  date: z.coerce.date().optional(),
})

export type FiscalDeductionInput = z.infer<typeof FiscalDeductionSchema>
