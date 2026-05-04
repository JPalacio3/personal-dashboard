import { addDays, format, isAfter, isBefore, isSameDay, startOfDay } from "date-fns"
import type { BillKind } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"
import { expandBillToOccurrences, listActiveBills } from "@/lib/finance/bills"

export interface CashflowDay {
  date: string // YYYY-MM-DD
  expectedIn: number
  expectedOut: number
  projectedBalance: number
}

export interface BillOccurrence {
  date: string // YYYY-MM-DD
  billId: string
  name: string
  amount: number
  isIncome: boolean
  kind: BillKind
  icon: string | null
  color: string | null
  fromAccountName: string | null
  creditCardName: string | null
  categoryName: string | null
}

export interface CashflowProjection {
  startBalance: number
  days: CashflowDay[]
  occurrences: BillOccurrence[]
}

/**
 * Sum of liquid (non-card) account balances for the user.
 * Used as the anchor for the projected balance series.
 */
export async function getLiquidBalance(userId: string): Promise<number> {
  const result = await prisma.financialAccount.aggregate({
    _sum: { balance: true },
    where: { userId, isActive: true, deletedAt: null },
  })
  return result._sum.balance ?? 0
}

/**
 * Project bills + recurring incomes into a per-day cash flow series.
 *
 * - `expectedIn` / `expectedOut` reflect bill occurrences in the range (no
 *   real transactions — those are already baked into the current balance).
 * - `projectedBalance` is held flat at `startBalance` for days before today,
 *   and accumulates from today onward so the user sees the forward trajectory.
 */
export async function projectCashFlow(
  userId: string,
  startDate: Date,
  endDate: Date,
): Promise<CashflowProjection> {
  const start = startOfDay(startDate)
  const end = startOfDay(endDate)
  const today = startOfDay(new Date())

  const [startBalance, bills] = await Promise.all([
    getLiquidBalance(userId),
    listActiveBills(userId),
  ])

  // Expand every bill into concrete occurrences inside the window.
  const occurrences: BillOccurrence[] = []
  for (const bill of bills) {
    const dates = expandBillToOccurrences(bill, start, end)
    for (const d of dates) {
      occurrences.push({
        date: format(d, "yyyy-MM-dd"),
        billId: bill.id,
        name: bill.name,
        amount: bill.amount,
        isIncome: bill.isIncome,
        kind: bill.kind,
        icon: bill.icon,
        color: bill.color,
        fromAccountName: bill.fromAccount?.name ?? null,
        creditCardName: bill.creditCard?.name ?? null,
        categoryName: bill.category?.name ?? null,
      })
    }
  }

  // Bucket occurrences by day.
  const byDay = new Map<string, { in: number; out: number }>()
  for (const occ of occurrences) {
    const slot = byDay.get(occ.date) ?? { in: 0, out: 0 }
    if (occ.isIncome) slot.in += occ.amount
    else slot.out += occ.amount
    byDay.set(occ.date, slot)
  }

  // Walk every day in the window and accumulate from `today` onward.
  const days: CashflowDay[] = []
  let runningBalance = startBalance
  let cursor = start
  while (!isAfter(cursor, end)) {
    const key = format(cursor, "yyyy-MM-dd")
    const slot = byDay.get(key) ?? { in: 0, out: 0 }
    const isPastDay = isBefore(cursor, today) && !isSameDay(cursor, today)

    if (!isPastDay) {
      runningBalance = runningBalance + slot.in - slot.out
    }

    days.push({
      date: key,
      expectedIn: slot.in,
      expectedOut: slot.out,
      projectedBalance: isPastDay ? startBalance : runningBalance,
    })
    cursor = addDays(cursor, 1)
  }

  return { startBalance, days, occurrences }
}

/**
 * Get bill occurrences for the next N days, sorted ascending.
 * Used by the upcoming bills sidebar.
 */
export async function getUpcomingOccurrences(
  userId: string,
  days: number,
): Promise<BillOccurrence[]> {
  const today = startOfDay(new Date())
  const end = addDays(today, days)
  const projection = await projectCashFlow(userId, today, end)
  return projection.occurrences.sort((a, b) => a.date.localeCompare(b.date))
}
