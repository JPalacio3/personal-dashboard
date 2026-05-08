/**
 * Deterministic food rating heuristic. Inspired by Lifesum's traffic light:
 *
 *   GREEN  — high protein density, balanced macros, low calorie density
 *   YELLOW — balanced or middling
 *   RED    — high in sugar/fat per gram, very calorie-dense, or empty calories
 *
 * The score (0–100, higher = healthier) ranks foods inside the same band so
 * the UI can sort them. The thresholds are intentionally conservative; the
 * goal is "useful at-a-glance" rather than nutrition-grade analysis.
 *
 * Inputs are per-serving (the values stored on `FoodItem`). We normalize to
 * "per 100g" before scoring so a 300g chicken breast and a 30g protein bar
 * are comparable. Items without enough data return null/UNRATED so the UI
 * shows "—".
 */

import type { FoodRating } from "@prisma/client"

export interface FoodMacros {
  /** grams (or ml) of the serving */
  quantity: number
  unit: string
  calories?: number | null
  protein?: number | null
  carbs?: number | null
  fats?: number | null
}

export interface RatingResult {
  rating: FoodRating | null
  /** 0..100, null when there isn't enough data to score. */
  score: number | null
  /** Short human reason, e.g. "alta proteína" — for the badge tooltip. */
  reason: string
}

const GRAM_UNITS = new Set(["g", "gram", "grams", "gramo", "gramos", "ml", "mililitro", "mililitros"])

/**
 * Returns macros normalized to "per 100g" so foods with different serving
 * sizes are comparable. Returns null if the unit isn't a mass/volume we can
 * reliably scale (cups, tablespoons, etc. — we'd need a density table).
 */
function per100g(food: FoodMacros): FoodMacros | null {
  if (!GRAM_UNITS.has(food.unit.toLowerCase())) return null
  if (food.quantity <= 0) return null
  const factor = 100 / food.quantity
  return {
    quantity: 100,
    unit: "g",
    calories: food.calories != null ? food.calories * factor : null,
    protein: food.protein != null ? food.protein * factor : null,
    carbs: food.carbs != null ? food.carbs * factor : null,
    fats: food.fats != null ? food.fats * factor : null,
  }
}

function clamp(n: number, min = 0, max = 100): number {
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

export function computeFoodRating(food: FoodMacros): RatingResult {
  const norm = per100g(food)
  if (!norm) {
    // Unknown serving unit — fall back to comparing macros at face value if
    // we have at least calories.
    if (food.calories == null) {
      return { rating: null, score: null, reason: "Sin datos" }
    }
    // Coarse heuristic for non-mass units.
    if (food.calories > 400) return { rating: "RED", score: 25, reason: "Alta densidad calórica" }
    if (food.calories > 200) return { rating: "YELLOW", score: 50, reason: "Densidad calórica media" }
    return { rating: "GREEN", score: 70, reason: "Baja densidad calórica" }
  }

  const cal = norm.calories ?? 0
  const protein = norm.protein ?? 0
  const carbs = norm.carbs ?? 0
  const fats = norm.fats ?? 0

  // Heuristic components (each 0..1, higher = healthier)
  // 1. Protein density: 25g/100g → 1.0; 0g → 0
  const proteinScore = clamp(protein / 25, 0, 1)

  // 2. Calorie density penalty: 100kcal/100g → ~1.0, 500kcal/100g → ~0
  const calorieScore = clamp(1 - (cal - 100) / 400, 0, 1)

  // 3. Fat penalty: 0g/100g → 1.0, 25g/100g → 0
  const fatScore = clamp(1 - fats / 25, 0, 1)

  // 4. Carb-to-protein ratio penalty for sugar bombs (high carbs, no protein)
  const carbBalance = protein > 0 ? clamp(1 - (carbs - protein * 2) / 60, 0, 1) : clamp(1 - carbs / 60, 0, 1)

  const composite = (proteinScore * 0.35 + calorieScore * 0.25 + fatScore * 0.2 + carbBalance * 0.2)
  const score = clamp(Math.round(composite * 100), 0, 100)

  // Sticky bands
  let rating: FoodRating
  let reason: string
  if (score >= 70) {
    rating = "GREEN"
    reason = protein >= 15 ? "Alta proteína, densidad balanceada" : "Buena densidad nutricional"
  } else if (score >= 45) {
    rating = "YELLOW"
    reason = "Densidad nutricional media"
  } else {
    rating = "RED"
    if (cal > 400) reason = "Muy calórico (>400 kcal/100g)"
    else if (fats > 20) reason = "Alto en grasa (>20 g/100g)"
    else if (carbs > 50 && protein < 5) reason = "Carbos vacíos (sin proteína)"
    else reason = "Densidad nutricional baja"
  }

  return { rating, score, reason }
}

/** Tailwind-ready color tokens per rating, used by badges and rows. */
export const RATING_COLORS: Record<FoodRating, { dot: string; text: string; bg: string; border: string }> = {
  GREEN: {
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    border: "border-emerald-200 dark:border-emerald-900/40",
  },
  YELLOW: {
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    border: "border-amber-200 dark:border-amber-900/40",
  },
  RED: {
    dot: "bg-rose-500",
    text: "text-rose-700 dark:text-rose-300",
    bg: "bg-rose-50 dark:bg-rose-950/30",
    border: "border-rose-200 dark:border-rose-900/40",
  },
}

export const RATING_LABELS: Record<FoodRating, string> = {
  GREEN: "Sano",
  YELLOW: "Moderado",
  RED: "Limitar",
}
