import { z } from "zod"

export const WaterIntakeSchema = z.object({
  amountMl: z.number().int().min(1).max(5000),
  source: z.string().max(40).optional(),
  date: z.string().optional(),
})

export const WaterGoalSchema = z.object({
  dailyGoalMl: z.number().int().min(250).max(10_000).optional(),
  reminderIntervalHours: z.number().int().min(1).max(12).optional(),
})

export const BodyMeasurementSchema = z.object({
  date: z.string().min(1),
  weightKg: z.number().min(0).max(500).nullable().optional(),
  bodyFatPercent: z.number().min(0).max(80).nullable().optional(),
  waistCm: z.number().min(0).max(300).nullable().optional(),
  hipCm: z.number().min(0).max(300).nullable().optional(),
  chestCm: z.number().min(0).max(300).nullable().optional(),
  armCm: z.number().min(0).max(150).nullable().optional(),
  thighCm: z.number().min(0).max(200).nullable().optional(),
  neckCm: z.number().min(0).max(150).nullable().optional(),
  restingHeartRate: z.number().int().min(20).max(220).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
})

export type WaterIntakeInput = z.infer<typeof WaterIntakeSchema>
export type WaterGoalInput = z.infer<typeof WaterGoalSchema>
export type BodyMeasurementInput = z.infer<typeof BodyMeasurementSchema>
