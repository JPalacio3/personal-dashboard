import { addMonths, differenceInCalendarDays, getDaysInMonth, startOfDay } from "date-fns"

interface CardForOptimizer {
  id: string
  name: string
  color: string | null
  creditLimit: number
  currentBalance: number
  annualInterestRate: number
  cutoffDay: number
  paymentDay: number
  minimumPaymentRate: number
  lastStatementBalance: number | null
  lastStatementDate: Date | null
}

export interface UtilizationInfo {
  ratio: number // 0..1+ (can exceed when over-limit)
  level: "healthy" | "warning" | "danger"
  availableCredit: number
}

export interface NoInterestPayment {
  amount: number
  source: "statement" | "estimated" // "statement" if real lastStatementBalance, else fallback
  paymentDate: Date
  daysUntilPayment: number
  isOverdue: boolean
}

export interface MinimumPaymentMonth {
  month: number // 0-indexed (0 = current month, 1 = next, ...)
  startBalance: number
  interest: number
  payment: number
  endBalance: number
  cumulativeInterest: number
}

export interface MinimumPaymentSimulation {
  months: MinimumPaymentMonth[]
  totalInterest: number
  monthsToZero: number | null // null if balance never reaches 0 within window
}

/**
 * Compute the utilization ratio (currentBalance / creditLimit) and bucket it
 * into healthy / warning / danger zones (matches plan A4: <30 / <70 / >=70).
 */
export function getUtilization(
  currentBalance: number,
  creditLimit: number,
): UtilizationInfo {
  const ratio = creditLimit > 0 ? currentBalance / creditLimit : 0
  const availableCredit = Math.max(0, creditLimit - currentBalance)
  const level: UtilizationInfo["level"] =
    ratio >= 0.7 ? "danger" : ratio >= 0.3 ? "warning" : "healthy"
  return { ratio, level, availableCredit }
}

/**
 * Get the next paymentDay date that is on or after `today`.
 * Independent of cutoff — used for the "pay $X by DD/MM/YYYY" countdown.
 */
export function getNextPaymentDate(paymentDay: number, today: Date = new Date()): Date {
  const start = startOfDay(today)
  const day = start.getDate()
  const candidateDay = Math.min(paymentDay, getDaysInMonth(start))
  if (day <= candidateDay) {
    return new Date(start.getFullYear(), start.getMonth(), candidateDay)
  }
  const next = addMonths(start, 1)
  const nextDay = Math.min(paymentDay, getDaysInMonth(next))
  return new Date(next.getFullYear(), next.getMonth(), nextDay)
}

/**
 * Compute the amount to pay before the next paymentDay so no interest accrues.
 *
 * If a real `lastStatementBalance` is set, that's the amount that must be paid
 * by the next paymentDay. Otherwise we fall back to the current balance
 * (an estimate — purchases made after the cutoff are technically next cycle).
 */
export function computeNoInterestPayment(
  card: CardForOptimizer,
  today: Date = new Date(),
): NoInterestPayment {
  const start = startOfDay(today)
  const paymentDate = getNextPaymentDate(card.paymentDay, start)
  const daysUntilPayment = differenceInCalendarDays(paymentDate, start)
  const useStatement =
    card.lastStatementBalance != null && card.lastStatementBalance > 0

  return {
    amount: useStatement ? card.lastStatementBalance! : card.currentBalance,
    source: useStatement ? "statement" : "estimated",
    paymentDate,
    daysUntilPayment,
    isOverdue: daysUntilPayment < 0,
  }
}

/**
 * Simulate balance + interest accrual when paying only the minimum each month.
 *
 * Each month:
 *   interest = balance * (annualInterestRate / 100 / 12)
 *   minimumPayment = max(balance * minimumPaymentRate, balance + interest if very low)
 *   balance' = balance + interest − minimumPayment
 *
 * Stops early if balance hits 0.
 */
export function simulateMinimumPaymentInterest(
  card: CardForOptimizer,
  monthsAhead = 12,
): MinimumPaymentSimulation {
  const monthlyRate = card.annualInterestRate / 100 / 12
  const startingBalance = card.lastStatementBalance ?? card.currentBalance

  const months: MinimumPaymentMonth[] = []
  let balance = startingBalance
  let cumulative = 0
  let monthsToZero: number | null = null

  for (let m = 0; m < monthsAhead; m++) {
    if (balance <= 0) break
    const interest = balance * monthlyRate
    const grossBalance = balance + interest
    const rawMinimum = balance * card.minimumPaymentRate
    // If the minimum payment doesn't even cover interest, the balance grows
    // forever — we still record the row so the user sees the trap.
    const payment = Math.min(grossBalance, Math.max(rawMinimum, interest > 0 ? 0 : grossBalance))
    const endBalance = Math.max(0, grossBalance - payment)
    cumulative += interest

    months.push({
      month: m,
      startBalance: balance,
      interest,
      payment,
      endBalance,
      cumulativeInterest: cumulative,
    })

    if (endBalance === 0 && monthsToZero == null) monthsToZero = m + 1
    balance = endBalance
  }

  return {
    months,
    totalInterest: cumulative,
    monthsToZero,
  }
}
