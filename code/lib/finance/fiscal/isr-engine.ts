/**
 * Motor de cálculo ISR — Funciones puras (sin DB)
 * Implementa cálculo provisional mensual acumulativo y anual.
 */

import {
  type IsrBracket,
  ISR_MONTHLY_2026,
  ISR_ANNUAL_2026,
  UMA_ANNUAL_2026,
  DEDUCTION_CAP_UMAS,
  DEDUCTION_CAP_INCOME_PCT,
  BLIND_DEDUCTION_ARRENDAMIENTO_PCT,
  TUITION_CAPS,
} from "./isr-tables"

// ============================================
// TYPES
// ============================================

export interface IsrResult {
  lowerLimit: number
  surplus: number
  surplusRate: number
  surplusTax: number
  fixedFee: number
  grossIsr: number
}

export interface MonthlyIsrResult extends IsrResult {
  month: number
  cumulativeIncome: number
  cumulativeDeductions: number
  taxableBase: number
  totalWithheld: number
  previousPayments: number
  isrPayable: number
  isrInFavor: number
}

export interface AnnualIsrResult extends IsrResult {
  totalIncome: number
  totalDeductions: number
  taxableBase: number
  totalWithheld: number
  isrPayable: number
  isrInFavor: number
}

export interface IncomeEntry {
  regime: string
  grossAmount: number
  isrWithheld: number
  period: Date | string // YYYY-MM-01
}

export interface DeductionEntry {
  categorySlug: string
  regime: string | null
  amount: number
  period: Date | string
}

export interface DeductionCategoryLimit {
  slug: string
  name: string
  used: number
  limit: number | null // null = sin tope específico
  remaining: number | null
  percentage: number // 0-100
}

// ============================================
// CORE ISR CALCULATION
// ============================================

/**
 * Calcula ISR bruto dada una base gravable y tabla de rangos.
 */
export function calculateIsr(taxableBase: number, table: IsrBracket[]): IsrResult {
  if (taxableBase <= 0) {
    return { lowerLimit: 0, surplus: 0, surplusRate: 0, surplusTax: 0, fixedFee: 0, grossIsr: 0 }
  }

  const bracket = table.find(
    (b) => taxableBase >= b.lowerLimit && taxableBase <= b.upperLimit
  )

  if (!bracket) {
    // Shouldn't happen, but fallback to last bracket
    const last = table[table.length - 1]
    const surplus = taxableBase - last.lowerLimit
    const surplusTax = surplus * (last.rate / 100)
    return {
      lowerLimit: last.lowerLimit,
      surplus,
      surplusRate: last.rate,
      surplusTax,
      fixedFee: last.fixedFee,
      grossIsr: last.fixedFee + surplusTax,
    }
  }

  const surplus = taxableBase - bracket.lowerLimit
  const surplusTax = surplus * (bracket.rate / 100)

  return {
    lowerLimit: bracket.lowerLimit,
    surplus,
    surplusRate: bracket.rate,
    surplusTax,
    fixedFee: bracket.fixedFee,
    grossIsr: bracket.fixedFee + surplusTax,
  }
}

// ============================================
// DEDUCTION CAPS
// ============================================

/**
 * Tope global de deducciones personales: menor entre 5 UMAs anuales o 15% del ingreso bruto.
 */
export function getPersonalDeductionCap(totalAnnualIncome: number): number {
  const umasCap = DEDUCTION_CAP_UMAS * UMA_ANNUAL_2026
  const incomeCap = totalAnnualIncome * DEDUCTION_CAP_INCOME_PCT
  return Math.min(umasCap, incomeCap)
}

/**
 * Deducción ciega del 35% para régimen 606 (Arrendamiento).
 */
export function calculateBlindDeduction(arrendamientoIncome: number): number {
  return arrendamientoIncome * BLIND_DEDUCTION_ARRENDAMIENTO_PCT
}

// ============================================
// MONTHLY PROVISIONAL ISR (Acumulativo)
// ============================================

/**
 * Calcula ISR provisional acumulativo para un mes dado.
 * Acumula ingresos y deducciones de enero al mes actual,
 * resta pagos provisionales previos.
 */
export function calculateMonthlyProvisionalIsr(
  incomes: IncomeEntry[],
  deductions: DeductionEntry[],
  month: number, // 1-12
  year: number,
  previousPayments: number = 0
): MonthlyIsrResult {
  // Acumular ingresos ene → mes actual
  const cumulativeIncome = incomes
    .filter((i) => {
      const d = new Date(i.period)
      return d.getFullYear() === year && d.getMonth() + 1 <= month
    })
    .reduce((sum, i) => sum + i.grossAmount, 0)

  // Acumular retenciones
  const totalWithheld = incomes
    .filter((i) => {
      const d = new Date(i.period)
      return d.getFullYear() === year && d.getMonth() + 1 <= month
    })
    .reduce((sum, i) => sum + i.isrWithheld, 0)

  // Acumular deducciones
  const cumulativeDeductions = deductions
    .filter((d) => {
      const dt = new Date(d.period)
      return dt.getFullYear() === year && dt.getMonth() + 1 <= month
    })
    .reduce((sum, d) => sum + d.amount, 0)

  const taxableBase = Math.max(0, cumulativeIncome - cumulativeDeductions)

  const isr = calculateIsr(taxableBase, ISR_MONTHLY_2026)

  const netIsr = isr.grossIsr - totalWithheld - previousPayments
  const isrPayable = Math.max(0, netIsr)
  const isrInFavor = Math.max(0, -netIsr)

  return {
    month,
    cumulativeIncome,
    cumulativeDeductions: cumulativeDeductions,
    taxableBase,
    ...isr,
    totalWithheld,
    previousPayments,
    isrPayable,
    isrInFavor,
  }
}

// ============================================
// ANNUAL ISR CALCULATION
// ============================================

/**
 * Calcula ISR anual acumulando todos los regímenes.
 */
export function calculateAnnualIsr(
  incomes: IncomeEntry[],
  deductions: DeductionEntry[],
  year: number
): AnnualIsrResult {
  const yearIncomes = incomes.filter((i) => new Date(i.period).getFullYear() === year)
  const yearDeductions = deductions.filter((d) => new Date(d.period).getFullYear() === year)

  const totalIncome = yearIncomes.reduce((s, i) => s + i.grossAmount, 0)
  const totalDeductions = yearDeductions.reduce((s, d) => s + d.amount, 0)
  const totalWithheld = yearIncomes.reduce((s, i) => s + i.isrWithheld, 0)

  const taxableBase = Math.max(0, totalIncome - totalDeductions)

  const isr = calculateIsr(taxableBase, ISR_ANNUAL_2026)

  const netIsr = isr.grossIsr - totalWithheld
  const isrPayable = Math.max(0, netIsr)
  const isrInFavor = Math.max(0, -netIsr)

  return {
    totalIncome,
    totalDeductions,
    taxableBase,
    ...isr,
    totalWithheld,
    isrPayable,
    isrInFavor,
  }
}

// ============================================
// DEDUCTION USAGE BY CATEGORY
// ============================================

export interface CategoryMeta {
  slug: string
  name: string
  capType?: string
  capValue?: number
  exempt?: boolean
}

/**
 * Calcula uso y límites por categoría de deducción.
 */
export function getDeductionUsageByCategory(
  deductions: DeductionEntry[],
  totalIncome: number,
  categories: CategoryMeta[]
): DeductionCategoryLimit[] {
  return categories.map((cat) => {
    const used = deductions
      .filter((d) => d.categorySlug === cat.slug)
      .reduce((s, d) => s + d.amount, 0)

    let limit: number | null = null

    if (cat.capType === "fixed" && cat.capValue != null) {
      limit = cat.capValue
    } else if (cat.capType === "umas" && cat.capValue != null) {
      limit = cat.capValue * UMA_ANNUAL_2026
    } else if (cat.capType === "income_pct" && cat.capValue != null) {
      limit = totalIncome * cat.capValue
    } else if (cat.capType === "salary_pct" && cat.capValue != null) {
      limit = totalIncome * cat.capValue // simplified: uses total income
    } else if (cat.capType === "tuition") {
      limit = TUITION_CAPS[cat.slug.replace("colegiaturas-", "")] || null
    }

    const remaining = limit != null ? Math.max(0, limit - used) : null
    const percentage = limit != null && limit > 0 ? Math.min(100, (used / limit) * 100) : 0

    return { slug: cat.slug, name: cat.name, used, limit, remaining, percentage }
  })
}

/**
 * Obtiene el tope global y uso actual de deducciones personales.
 */
export function getGlobalDeductionUsage(
  personalDeductions: DeductionEntry[],
  totalIncome: number
): { used: number; cap: number; remaining: number; percentage: number } {
  const used = personalDeductions.reduce((s, d) => s + d.amount, 0)
  const cap = getPersonalDeductionCap(totalIncome)
  const remaining = Math.max(0, cap - used)
  const percentage = cap > 0 ? Math.min(100, (used / cap) * 100) : 0
  return { used, cap, remaining, percentage }
}
