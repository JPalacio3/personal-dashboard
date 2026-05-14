/**
 * Credit Card utility functions
 * - Days to payment calculation
 * - Post-cutoff detection
 * - Top 3 cards recommendation
 */

import { addMonths, differenceInCalendarDays, startOfDay } from "date-fns"
import { prisma } from "@/lib/db/prisma"
import { getUtilization } from "@/lib/finance/cc-optimizer"

export interface CardRecommendation {
  id: string
  name: string
  color: string | null
  creditLimit: number
  currentBalance: number
  availableCredit: number
  daysToPayment: number
  isAfterCutoff: boolean
  cutoffDay: number
  paymentDay: number
  // A4: utilization signals
  utilizationRatio: number
  utilizationLevel: "healthy" | "warning" | "danger"
}

// Clamp a (year, month, day) to a valid date — months with fewer days roll back
// to their last day (e.g. cutoff 30 in Feb → 28/29). Month is 0-indexed.
function clampDayToMonth(year: number, monthZeroIdx: number, day: number): Date {
  const lastDay = new Date(year, monthZeroIdx + 1, 0).getDate()
  return new Date(year, monthZeroIdx, Math.min(day, lastDay))
}

/**
 * Calculate days from today until the payment due date of the billing cycle
 * a purchase made TODAY would land in.
 *
 * Cycle model:
 *   1. Next cutoff = first cutoff date ≥ today.
 *      - hoy.día <= cutoffDay → corte del mes actual
 *      - hoy.día >  cutoffDay → corte del mes siguiente
 *      (cutoffDay > daysInMonth se clampa al último día — corte 30 en feb = 28/29)
 *   2. Payment date for that cycle:
 *      - paymentDay >  cutoffDay → pago en el MISMO mes que el corte
 *      - paymentDay <= cutoffDay → pago en el mes SIGUIENTE al corte
 */
export function calculateDaysToPayment(
  cutoffDay: number,
  paymentDay: number,
  today: Date = new Date()
): number {
  const t = startOfDay(today)

  const cutoffThisMonth = clampDayToMonth(t.getFullYear(), t.getMonth(), cutoffDay)
  const nextCutoff =
    differenceInCalendarDays(cutoffThisMonth, t) >= 0
      ? cutoffThisMonth
      : (() => {
          const nm = addMonths(t, 1)
          return clampDayToMonth(nm.getFullYear(), nm.getMonth(), cutoffDay)
        })()

  const paymentAnchor = paymentDay > cutoffDay ? nextCutoff : addMonths(nextCutoff, 1)
  const paymentDate = clampDayToMonth(
    paymentAnchor.getFullYear(),
    paymentAnchor.getMonth(),
    paymentDay,
  )

  return Math.max(0, differenceInCalendarDays(paymentDate, t))
}

/**
 * True if today is within the first 20 days after the most recent cutoff —
 * the UX "optimal purchase window". Looks at the LAST cutoff (which may be
 * in the previous month if today is early in the current month), not just
 * this month's cutoff, so the badge stays accurate across month crossings.
 */
export function isAfterCutoff(cutoffDay: number, today: Date = new Date()): boolean {
  const t = startOfDay(today)
  const cutoffThisMonth = clampDayToMonth(t.getFullYear(), t.getMonth(), cutoffDay)

  const lastCutoff =
    differenceInCalendarDays(t, cutoffThisMonth) >= 0
      ? cutoffThisMonth
      : (() => {
          const pm = addMonths(t, -1)
          return clampDayToMonth(pm.getFullYear(), pm.getMonth(), cutoffDay)
        })()

  const daysSinceCutoff = differenceInCalendarDays(t, lastCutoff)
  return daysSinceCutoff > 0 && daysSinceCutoff <= 20
}

/**
 * Get top 3 credit cards recommended for purchases
 * Ordered by most days to payment (descending)
 */
export async function getTop3CardsForPurchase(userId: string): Promise<CardRecommendation[]> {
  const cards = await prisma.creditCard.findMany({
    where: {
      userId,
      isActive: true,
    },
    orderBy: { sortOrder: "asc" },
  })

  const today = new Date()

  const recommendations: CardRecommendation[] = cards
    .filter((card) => card.creditLimit - card.currentBalance > 0)
    .map((card) => {
      const util = getUtilization(card.currentBalance, card.creditLimit)
      return {
        id: card.id,
        name: card.name,
        color: card.color,
        creditLimit: card.creditLimit,
        currentBalance: card.currentBalance,
        availableCredit: card.creditLimit - card.currentBalance,
        daysToPayment: calculateDaysToPayment(card.cutoffDay, card.paymentDay, today),
        isAfterCutoff: isAfterCutoff(card.cutoffDay, today),
        cutoffDay: card.cutoffDay,
        paymentDay: card.paymentDay,
        utilizationRatio: util.ratio,
        utilizationLevel: util.level,
      }
    })
    .sort((a, b) => b.daysToPayment - a.daysToPayment)

  return recommendations.slice(0, 3)
}
