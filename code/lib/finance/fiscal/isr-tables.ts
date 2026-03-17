/**
 * Tablas ISR México 2026 — Anexo 8 DOF
 * Actualizadas anualmente. UMA vigente desde febrero 2026.
 */

export interface IsrBracket {
  lowerLimit: number
  upperLimit: number
  fixedFee: number
  rate: number // porcentaje (ej: 1.92, 6.40, 35.00)
}

// ============================================
// TABLAS MENSUALES (Artículo 96 LISR)
// ============================================

export const ISR_MONTHLY_2026: IsrBracket[] = [
  { lowerLimit: 0.01, upperLimit: 746.04, fixedFee: 0, rate: 1.92 },
  { lowerLimit: 746.05, upperLimit: 6332.05, fixedFee: 14.32, rate: 6.40 },
  { lowerLimit: 6332.06, upperLimit: 11128.01, fixedFee: 371.83, rate: 10.88 },
  { lowerLimit: 11128.02, upperLimit: 12935.82, fixedFee: 893.63, rate: 16.00 },
  { lowerLimit: 12935.83, upperLimit: 15487.71, fixedFee: 1182.88, rate: 17.92 },
  { lowerLimit: 15487.72, upperLimit: 31236.49, fixedFee: 1640.18, rate: 21.36 },
  { lowerLimit: 31236.50, upperLimit: 49233.00, fixedFee: 5004.12, rate: 23.52 },
  { lowerLimit: 49233.01, upperLimit: 93993.90, fixedFee: 9236.89, rate: 30.00 },
  { lowerLimit: 93993.91, upperLimit: 125325.20, fixedFee: 22665.17, rate: 32.00 },
  { lowerLimit: 125325.21, upperLimit: 375975.61, fixedFee: 32691.18, rate: 34.00 },
  { lowerLimit: 375975.62, upperLimit: Infinity, fixedFee: 117912.32, rate: 35.00 },
]

// ============================================
// TABLAS ANUALES (Artículo 152 LISR)
// ============================================

export const ISR_ANNUAL_2026: IsrBracket[] = [
  { lowerLimit: 0.01, upperLimit: 8952.49, fixedFee: 0, rate: 1.92 },
  { lowerLimit: 8952.50, upperLimit: 75984.55, fixedFee: 171.88, rate: 6.40 },
  { lowerLimit: 75984.56, upperLimit: 133536.07, fixedFee: 4461.94, rate: 10.88 },
  { lowerLimit: 133536.08, upperLimit: 155229.80, fixedFee: 10723.55, rate: 16.00 },
  { lowerLimit: 155229.81, upperLimit: 185852.57, fixedFee: 14194.54, rate: 17.92 },
  { lowerLimit: 185852.58, upperLimit: 374837.88, fixedFee: 19682.13, rate: 21.36 },
  { lowerLimit: 374837.89, upperLimit: 590795.99, fixedFee: 60049.40, rate: 23.52 },
  { lowerLimit: 590796.00, upperLimit: 1127926.84, fixedFee: 110842.74, rate: 30.00 },
  { lowerLimit: 1127926.85, upperLimit: 1503902.46, fixedFee: 271981.99, rate: 32.00 },
  { lowerLimit: 1503902.47, upperLimit: 4511707.37, fixedFee: 392294.17, rate: 34.00 },
  { lowerLimit: 4511707.38, upperLimit: Infinity, fixedFee: 1414947.85, rate: 35.00 },
]

// ============================================
// UMA 2026 (Unidad de Medida y Actualización)
// ============================================

export const UMA_DAILY_2026 = 108.57
export const UMA_MONTHLY_2026 = UMA_DAILY_2026 * 30.4
export const UMA_ANNUAL_2026 = UMA_DAILY_2026 * 365 // 39,628.05

// ============================================
// LÍMITES DE DEDUCCIONES PERSONALES
// ============================================

/** Aportaciones complementarias de retiro — tope anual */
export const RETIREMENT_CAP = 152_000

/** Lentes ópticos graduados — tope por persona */
export const OPTICAL_CAP = 2_500

/** Gastos funerarios — tope en UMAs anuales */
export const FUNERAL_CAP_UMAS = 1

/** Donativos — porcentaje máximo de ingresos acumulables */
export const DONATION_PCT = 0.07

/** Tope global de deducciones personales — UMAs anuales */
export const DEDUCTION_CAP_UMAS = 5

/** Tope global de deducciones personales — porcentaje de ingresos brutos */
export const DEDUCTION_CAP_INCOME_PCT = 0.15

/** Colegiaturas — topes anuales por nivel educativo */
export const TUITION_CAPS: Record<string, number> = {
  preescolar: 14_200,
  primaria: 12_900,
  secundaria: 19_900,
  "prof-tecnico": 17_100,
  bachillerato: 24_500,
}

/** Impuestos locales sobre salarios — tope porcentaje */
export const LOCAL_TAX_SALARY_PCT = 0.05

/** Deducción ciega arrendamiento — porcentaje */
export const BLIND_DEDUCTION_ARRENDAMIENTO_PCT = 0.35

// ============================================
// TASAS DE RETENCIÓN POR RÉGIMEN (sugeridas)
// ============================================

export const WITHHOLDING_RATES: Partial<Record<string, number>> = {
  R605_SUELDOS: 0, // variable, depende de tabla
  R612_EMPRESARIAL: 0, // pagos provisionales propios
  R606_ARRENDAMIENTO: 10,
  R614_INTERESES: 0.15, // tasa de retención sobre capital
  R611_DIVIDENDOS: 10,
  R607_ENAJENACION: 0, // variable
}
