import { z } from "zod"

export const BILL_KINDS = [
  "SUBSCRIPTION",
  "UTILITY",
  "RENT",
  "INSURANCE",
  "LOAN",
  "MEMBERSHIP",
  "OTHER",
] as const

export const RECURRENCE_FREQUENCIES = [
  "DAILY",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "BIMONTHLY",
  "QUARTERLY",
  "YEARLY",
] as const

const FREQUENCIES_REQUIRING_DAY_OF_MONTH = new Set([
  "MONTHLY",
  "BIMONTHLY",
  "QUARTERLY",
  "YEARLY",
])

const FREQUENCIES_REQUIRING_DAY_OF_WEEK = new Set(["WEEKLY", "BIWEEKLY"])

export const RecurringBillSchema = z
  .object({
    name: z.string().min(1, "El nombre es requerido").max(120),
    kind: z.enum(BILL_KINDS),
    amount: z.number().positive("El monto debe ser positivo"),
    currency: z.enum(["MXN", "USD"]).default("MXN"),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
    dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
    startDate: z.string().or(z.date()),
    endDate: z.string().or(z.date()).optional().nullable(),
    fromAccountId: z.string().cuid().optional().nullable(),
    creditCardId: z.string().cuid().optional().nullable(),
    categoryId: z.string().cuid().optional().nullable(),
    isAutoCharge: z.boolean().default(false),
    reminderDaysBefore: z.number().int().min(0).max(30).default(3),
    isIncome: z.boolean().default(false),
    notes: z.string().max(500).optional().nullable(),
    icon: z.string().max(20).optional().nullable(),
    color: z.string().max(20).optional().nullable(),
  })
  .refine(
    (data) =>
      !FREQUENCIES_REQUIRING_DAY_OF_MONTH.has(data.frequency) ||
      data.dayOfMonth != null,
    {
      message: "dayOfMonth es requerido para esta frecuencia",
      path: ["dayOfMonth"],
    },
  )
  .refine(
    (data) =>
      !FREQUENCIES_REQUIRING_DAY_OF_WEEK.has(data.frequency) ||
      data.dayOfWeek != null,
    {
      message: "dayOfWeek es requerido para esta frecuencia",
      path: ["dayOfWeek"],
    },
  )
  .refine((data) => !(data.fromAccountId && data.creditCardId), {
    message: "Solo una fuente: cuenta o tarjeta",
    path: ["creditCardId"],
  })

export type RecurringBillInput = z.infer<typeof RecurringBillSchema>
