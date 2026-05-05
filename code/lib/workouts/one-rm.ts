/**
 * One-Rep Max (1RM) estimation formulas.
 *
 * All inputs are weight in kg and integer reps. Output is kg.
 * Formulas are well-established in strength training literature; we keep three
 * to allow comparison and let the UI surface a "best estimate" using the most
 * appropriate formula per rep range.
 */

export type OneRmFormula = "EPLEY" | "BRZYCKI" | "LOMBARDI"

/** Epley: 1RM = weight * (1 + reps/30). Best mid-range (4-10 reps). */
export function epley(weight: number, reps: number): number {
  if (weight <= 0 || reps < 1) return 0
  if (reps === 1) return weight
  return weight * (1 + reps / 30)
}

/** Brzycki: 1RM = weight * 36 / (37 - reps). Best low-rep (≤10). */
export function brzycki(weight: number, reps: number): number {
  if (weight <= 0 || reps < 1) return 0
  if (reps === 1) return weight
  if (reps >= 37) return 0
  return (weight * 36) / (37 - reps)
}

/** Lombardi: 1RM = weight * reps^0.10. Smooth across rep ranges. */
export function lombardi(weight: number, reps: number): number {
  if (weight <= 0 || reps < 1) return 0
  if (reps === 1) return weight
  return weight * Math.pow(reps, 0.1)
}

const FORMULAS: Record<OneRmFormula, (w: number, r: number) => number> = {
  EPLEY: epley,
  BRZYCKI: brzycki,
  LOMBARDI: lombardi,
}

export interface OneRmEstimate {
  value: number
  formula: OneRmFormula
  sourceWeightKg: number
  sourceReps: number
}

const LBS_TO_KG = 0.453592

function toKg(weight: number, weightUnit: string): number {
  return weightUnit === "lbs" ? weight * LBS_TO_KG : weight
}

interface SetInput {
  weight: number | null
  reps: number
  weightUnit?: string
}

/**
 * Pick the formula that fits the rep range best:
 * - 1 rep: trivially the lifted weight
 * - 2-10 reps: Brzycki (fits low-rep curves)
 * - 11+ reps: Epley (less aggressive at high reps than Brzycki, which inflates)
 *
 * For a stable cross-comparison we always also compute Lombardi but don't return
 * it as the default; callers can request it explicitly.
 */
function pickFormula(reps: number): OneRmFormula {
  if (reps <= 1) return "EPLEY" // any formula yields the same; pick EPLEY for consistency
  if (reps <= 10) return "BRZYCKI"
  return "EPLEY"
}

/**
 * Estimate 1RM for a single set using the auto-selected formula.
 * Returns 0 if the set lacks weight or has zero reps.
 */
export function estimateForSet(
  weight: number | null,
  reps: number,
  weightUnit: string = "kg",
  formula?: OneRmFormula
): OneRmEstimate {
  if (weight === null || weight <= 0 || reps < 1) {
    return { value: 0, formula: "EPLEY", sourceWeightKg: 0, sourceReps: reps }
  }
  const weightKg = toKg(weight, weightUnit)
  const chosen = formula ?? pickFormula(reps)
  const value = FORMULAS[chosen](weightKg, reps)
  return {
    value: Math.round(value * 100) / 100,
    formula: chosen,
    sourceWeightKg: weightKg,
    sourceReps: reps,
  }
}

/**
 * Find the most significant set across an exercise entry: the set whose
 * estimated 1RM is highest. This handles drop sets and pyramids correctly,
 * since one heavy low-rep set can easily out-estimate many lighter sets.
 *
 * Returns null if no set has weight + reps.
 */
export function bestEstimate(sets: SetInput[]): OneRmEstimate | null {
  let best: OneRmEstimate | null = null
  for (const s of sets) {
    const est = estimateForSet(s.weight, s.reps, s.weightUnit ?? "kg")
    if (est.value <= 0) continue
    if (!best || est.value > best.value) best = est
  }
  return best
}

/**
 * Convenience: collapse an Exercise row that uses the legacy `weight/reps/sets`
 * fields (no per-set details) into a single estimate. Treats the row as one
 * representative set.
 */
export function bestEstimateFromExerciseRow(args: {
  weight: number | null
  reps: number
  weightUnit?: string
  setDetails?: Array<{ weight: number | null; reps: number }>
}): OneRmEstimate | null {
  if (args.setDetails && args.setDetails.length > 0) {
    return bestEstimate(args.setDetails)
  }
  return bestEstimate([{ weight: args.weight, reps: args.reps, weightUnit: args.weightUnit }])
}
