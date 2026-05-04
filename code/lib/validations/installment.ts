import { z } from "zod"

export const INSTALLMENT_KINDS = ["CC_MSI", "PERSONAL_LOAN", "BNPL"] as const

export const InstallmentDebtSchema = z
  .object({
    name: z.string().min(1, "El nombre es requerido").max(120),
    kind: z.enum(INSTALLMENT_KINDS),
    principal: z.number().positive("El principal debe ser positivo"),
    currency: z.enum(["MXN", "USD"]).default("MXN"),
    installmentAmount: z.number().positive("El pago mensual debe ser positivo"),
    totalInstallments: z.number().int().min(1).max(120),
    paidInstallments: z.number().int().min(0).default(0),
    startDate: z.string().or(z.date()),
    paymentDay: z.number().int().min(1).max(31),
    creditCardId: z.string().cuid().optional().nullable(),
    fromAccountId: z.string().cuid().optional().nullable(),
    interestRate: z.number().min(0).max(200).default(0),
    notes: z.string().max(500).optional().nullable(),
  })
  .refine((data) => data.paidInstallments <= data.totalInstallments, {
    message: "paidInstallments no puede exceder totalInstallments",
    path: ["paidInstallments"],
  })
  .refine(
    (data) => data.kind !== "CC_MSI" || data.creditCardId,
    {
      message: "MSI requiere una tarjeta de crédito",
      path: ["creditCardId"],
    },
  )
  .refine((data) => !(data.fromAccountId && data.creditCardId), {
    message: "Solo una fuente: cuenta o tarjeta",
    path: ["creditCardId"],
  })

export type InstallmentDebtInput = z.infer<typeof InstallmentDebtSchema>
