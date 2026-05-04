import { addMonths, getDaysInMonth, isAfter, isBefore, startOfDay } from "date-fns"
import { prisma } from "@/lib/db/prisma"

interface InstallmentDateFields {
  startDate: Date
  paymentDay: number
  totalInstallments: number
  paidInstallments: number
}

/**
 * Pending balance still owed by the user.
 * Uses (totalInstallments - paidInstallments) * installmentAmount so it stays
 * accurate after every mark-paid even if installmentAmount was rounded.
 */
export function getRemainingBalance(installment: {
  installmentAmount: number
  totalInstallments: number
  paidInstallments: number
}): number {
  const remaining = Math.max(0, installment.totalInstallments - installment.paidInstallments)
  return remaining * installment.installmentAmount
}

/**
 * Total amount the user has already paid against this installment.
 */
export function getPaidAmount(installment: {
  installmentAmount: number
  paidInstallments: number
}): number {
  return installment.paidInstallments * installment.installmentAmount
}

/**
 * Compute the date of installment N (1-indexed) given start date and paymentDay.
 *
 * Installment 1 lands on the first occurrence of paymentDay >= startDate.
 * Each subsequent installment is +1 month at the same paymentDay (clamped to month length).
 */
export function getInstallmentDate(
  fields: { startDate: Date; paymentDay: number },
  installmentNumber: number,
): Date {
  const start = startOfDay(fields.startDate)
  const startMonth = start.getMonth()
  const startYear = start.getFullYear()

  const firstCandidate = clampDayOfMonth(startYear, startMonth, fields.paymentDay)
  const monthOffset = isBefore(firstCandidate, start) ? 1 : 0
  const targetMonthOffset = monthOffset + (installmentNumber - 1)
  const target = addMonths(new Date(startYear, startMonth, 1), targetMonthOffset)
  return clampDayOfMonth(target.getFullYear(), target.getMonth(), fields.paymentDay)
}

/**
 * Generate the dates of remaining (unpaid) installments that fall inside [windowStart, windowEnd].
 *
 * Returns an array of { number, date } so callers can render "12/24".
 */
export function expandInstallmentsToOccurrences(
  installment: InstallmentDateFields,
  windowStart: Date,
  windowEnd: Date,
): { number: number; date: Date }[] {
  const occurrences: { number: number; date: Date }[] = []
  const wStart = startOfDay(windowStart)
  const wEnd = startOfDay(windowEnd)

  // First unpaid installment is paidInstallments + 1.
  for (let n = installment.paidInstallments + 1; n <= installment.totalInstallments; n++) {
    const d = getInstallmentDate(installment, n)
    if (isAfter(d, wEnd)) break
    if (!isBefore(d, wStart)) {
      occurrences.push({ number: n, date: d })
    }
  }
  return occurrences
}

/**
 * Date of the next unpaid installment, or null if all have been paid.
 */
export function getNextInstallmentDate(installment: InstallmentDateFields): Date | null {
  if (installment.paidInstallments >= installment.totalInstallments) return null
  return getInstallmentDate(installment, installment.paidInstallments + 1)
}

/**
 * List active installment debts for a user, with related accounts/cards.
 */
export function listActiveInstallments(userId: string) {
  return prisma.installmentDebt.findMany({
    where: { userId, isActive: true, deletedAt: null },
    include: {
      fromAccount: { select: { id: true, name: true, icon: true } },
      creditCard: { select: { id: true, name: true, color: true } },
    },
    orderBy: [{ paymentDay: "asc" }, { name: "asc" }],
  })
}

function clampDayOfMonth(year: number, month: number, dayOfMonth: number): Date {
  const lastDay = getDaysInMonth(new Date(year, month, 1))
  const day = Math.min(dayOfMonth, lastDay)
  return new Date(year, month, day)
}
