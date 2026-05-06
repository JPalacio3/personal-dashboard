/**
 * Achievement engine types.
 *
 * The DB stores `Achievement.threshold` as a JSON blob. The shape is one of
 * the discriminated unions below — `kind` selects which evaluator runs.
 * Adding a new kind = adding a case here and a function in `evaluators.ts`.
 */

export type AchievementTrigger =
  | "WORKOUT_CREATED" // gym or cardio
  | "CARDIO_CREATED"
  | "MEAL_CREATED"
  | "TRANSACTION_CREATED"
  | "EVENT_CREATED"
  | "MANUAL" // ad-hoc evaluation (e.g. from /achievements page)

export type Threshold =
  | { kind: "WORKOUT_COUNT"; count: number }
  | { kind: "GYM_WORKOUT_COUNT"; count: number }
  | { kind: "CARDIO_WORKOUT_COUNT"; count: number; cardioType?: "RUNNING" | "CYCLING" | "SWIMMING" }
  | { kind: "STREAK_DAYS"; days: number }
  | { kind: "ONE_RM_VALUE"; exerciseSlug: string; weightKg: number }
  | { kind: "CARDIO_TOTAL_DISTANCE"; distanceKm: number; cardioType?: "RUNNING" | "CYCLING" | "SWIMMING" }
  | { kind: "CARDIO_SINGLE_DISTANCE"; distanceKm: number; cardioType?: "RUNNING" | "CYCLING" | "SWIMMING" }
  | { kind: "CARDIO_BEST_PACE"; secondsPerKm: number; cardioType: "RUNNING" }
  | { kind: "MEAL_COUNT"; count: number }
  | { kind: "NUTRITION_STREAK"; days: number }
  | { kind: "BUDGET_HIT_STREAK"; periods: number }
  | { kind: "FAMILY_EVENT_COUNT"; count: number }

export interface EvaluationResult {
  unlocked: boolean
  /** 0..1 — used in the locked grid to show progress bars. */
  progress: number
  /** Optional info persisted with the unlock (peak value, workoutId, etc.). */
  metadata?: Record<string, unknown>
}

export interface UnlockedAchievement {
  id: string
  code: string
  name: string
  description: string
  icon: string
  category: string
}
