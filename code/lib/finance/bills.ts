import { addDays, addMonths, getDaysInMonth, isAfter, isBefore, startOfDay } from "date-fns"
import { prisma } from "@/lib/db/prisma"
import type { RecurrenceFrequency } from "@prisma/client"

interface BillRecurrenceFields {
  frequency: RecurrenceFrequency
  dayOfMonth: number | null
  dayOfWeek: number | null
  startDate: Date
  endDate: Date | null
}

/**
 * Compute the next firing date of a recurring bill that is on or after `fromDate`.
 * Returns null when the bill has ended (next occurrence would be after endDate).
 */
export function getNextDueDate(
  bill: BillRecurrenceFields,
  fromDate: Date = new Date(),
): Date | null {
  const start = startOfDay(bill.startDate)
  const cursor = startOfDay(fromDate)
  const target = isBefore(cursor, start) ? start : cursor

  const next = computeFirstOccurrence(bill, target)
  if (!next) return null
  if (bill.endDate && isAfter(next, startOfDay(bill.endDate))) return null
  return next
}

/**
 * Generate every occurrence of a bill within [windowStart, windowEnd] (inclusive).
 * Used by the cash-flow calendar in A2.
 */
export function expandBillToOccurrences(
  bill: BillRecurrenceFields,
  windowStart: Date,
  windowEnd: Date,
): Date[] {
  const occurrences: Date[] = []
  const limit = startOfDay(windowEnd)
  const billEnd = bill.endDate ? startOfDay(bill.endDate) : null

  let current = getNextDueDate(bill, windowStart)
  while (current && !isAfter(current, limit)) {
    if (billEnd && isAfter(current, billEnd)) break
    occurrences.push(current)
    const next = advance(bill, current)
    if (!next || (billEnd && isAfter(next, billEnd))) break
    current = next
  }
  return occurrences
}

/**
 * List active (non-deleted) recurring bills for a user, with related entities.
 */
export function listActiveBills(userId: string) {
  return prisma.recurringBill.findMany({
    where: { userId, isActive: true, deletedAt: null },
    include: {
      fromAccount: { select: { id: true, name: true, icon: true } },
      creditCard: { select: { id: true, name: true, color: true } },
      category: { select: { id: true, name: true, icon: true, color: true } },
    },
    orderBy: [{ dayOfMonth: "asc" }, { name: "asc" }],
  })
}

function computeFirstOccurrence(
  bill: BillRecurrenceFields,
  target: Date,
): Date | null {
  switch (bill.frequency) {
    case "DAILY":
      return target

    case "WEEKLY":
    case "BIWEEKLY": {
      const stride = bill.frequency === "WEEKLY" ? 7 : 14
      let anchor = startOfDay(bill.startDate)
      // Honor dayOfWeek (0=Sun..6=Sat, convención JS getDay): desplaza el anchor
      // al primer día con ese weekday en/después de startDate. La fase de
      // BIWEEKLY se conserva desde ese anchor, así toda ocurrencia cae en el
      // weekday elegido. Si es null (datos legacy) cae al weekday de startDate.
      if (bill.dayOfWeek != null) {
        const shift = (bill.dayOfWeek - anchor.getDay() + 7) % 7
        anchor = addDays(anchor, shift)
      }
      // El anchor puede caer después de startDate (y del target) tras el shift;
      // en ese caso la primera ocurrencia es el anchor mismo.
      if (isBefore(target, anchor)) return anchor
      const days = Math.max(0, Math.ceil((target.getTime() - anchor.getTime()) / 86_400_000))
      const remainder = days % stride
      const offset = remainder === 0 ? 0 : stride - remainder
      return addDays(target, offset)
    }

    case "MONTHLY":
    case "BIMONTHLY":
    case "QUARTERLY":
    case "YEARLY": {
      if (bill.dayOfMonth == null) return null
      const monthStride = monthIntervalFor(bill.frequency)
      const anchorMonth = startOfDay(bill.startDate).getMonth()
      const anchorYear = startOfDay(bill.startDate).getFullYear()

      // Find a candidate month at the right cadence whose dayOfMonth is >= target.
      let candidate = clampDayOfMonth(target.getFullYear(), target.getMonth(), bill.dayOfMonth)
      if (!isAlignedMonth(target.getFullYear(), target.getMonth(), anchorYear, anchorMonth, monthStride) || isBefore(candidate, target)) {
        const nextAlignment = nextAlignedMonth(target, anchorYear, anchorMonth, monthStride)
        candidate = clampDayOfMonth(nextAlignment.getFullYear(), nextAlignment.getMonth(), bill.dayOfMonth)
      }
      return candidate
    }
  }
}

function advance(bill: BillRecurrenceFields, from: Date): Date | null {
  switch (bill.frequency) {
    case "DAILY":
      return addDays(from, 1)
    case "WEEKLY":
      return addDays(from, 7)
    case "BIWEEKLY":
      return addDays(from, 14)
    case "MONTHLY":
    case "BIMONTHLY":
    case "QUARTERLY":
    case "YEARLY": {
      if (bill.dayOfMonth == null) return null
      const next = addMonths(from, monthIntervalFor(bill.frequency))
      return clampDayOfMonth(next.getFullYear(), next.getMonth(), bill.dayOfMonth)
    }
  }
}

function monthIntervalFor(frequency: RecurrenceFrequency): number {
  switch (frequency) {
    case "MONTHLY":
      return 1
    case "BIMONTHLY":
      return 2
    case "QUARTERLY":
      return 3
    case "YEARLY":
      return 12
    default:
      return 1
  }
}

function clampDayOfMonth(year: number, month: number, dayOfMonth: number): Date {
  const lastDay = getDaysInMonth(new Date(year, month, 1))
  const day = Math.min(dayOfMonth, lastDay)
  return new Date(year, month, day)
}

function isAlignedMonth(
  year: number,
  month: number,
  anchorYear: number,
  anchorMonth: number,
  stride: number,
): boolean {
  const monthsFromAnchor = (year - anchorYear) * 12 + (month - anchorMonth)
  return monthsFromAnchor >= 0 && monthsFromAnchor % stride === 0
}

function nextAlignedMonth(
  fromDate: Date,
  anchorYear: number,
  anchorMonth: number,
  stride: number,
): Date {
  const monthsFromAnchor = (fromDate.getFullYear() - anchorYear) * 12 + (fromDate.getMonth() - anchorMonth)
  const remainder = monthsFromAnchor < 0 ? -monthsFromAnchor % stride : monthsFromAnchor % stride
  const monthsToAdd = remainder === 0 ? stride : stride - remainder
  return addMonths(new Date(fromDate.getFullYear(), fromDate.getMonth(), 1), monthsToAdd)
}
