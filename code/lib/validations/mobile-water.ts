import { z } from "zod"

// YYYY-MM-DD
const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD")

export const ListWaterIntakesQuery = z
  .object({
    date: DateOnly.optional(),
    from: DateOnly.optional(),
    to: DateOnly.optional(),
  })
  .refine(
    (q) => (q.date ? !q.from && !q.to : !!q.from && !!q.to),
    "provide either `date` or both `from` and `to`"
  )
export type ListWaterIntakesQuery = z.infer<typeof ListWaterIntakesQuery>

export const CreateWaterIntakeRequest = z.object({
  date: DateOnly,
  amountMl: z.number().int().positive().max(10000),
  // Source es string libre — el cliente envía "manual" | "reminder" |
  // "preset:250" | "preset:500" | "preset:750" | "widget" | "import:fitbit"
  // (no enum estricto para permitir nuevos canales sin migración).
  source: z.string().max(32).optional(),
})
export type CreateWaterIntakeRequest = z.infer<typeof CreateWaterIntakeRequest>

export const UpdateWaterGoalRequest = z.object({
  dailyGoalMl: z.number().int().positive().max(20000),
  reminderIntervalHours: z.number().int().min(1).max(24),
})
export type UpdateWaterGoalRequest = z.infer<typeof UpdateWaterGoalRequest>
