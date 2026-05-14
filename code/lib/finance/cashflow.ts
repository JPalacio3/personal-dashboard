import { addDays, format, isAfter, isBefore, isSameDay, startOfDay } from "date-fns"
import type { BillKind, InstallmentKind } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"
import { summarizeBalances } from "@/lib/finance/account-utils"
import { expandBillToOccurrences, listActiveBills } from "@/lib/finance/bills"
import {
  expandInstallmentsToOccurrences,
  listActiveInstallments,
} from "@/lib/finance/installments"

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

export interface InstallmentOccurrence {
  date: string // YYYY-MM-DD
  installmentId: string
  name: string
  amount: number
  kind: InstallmentKind
  installmentNumber: number
  totalInstallments: number
  fromAccountName: string | null
  creditCardName: string | null
}

export interface CashflowProjection {
  startBalance: number
  days: CashflowDay[]
  occurrences: BillOccurrence[]
  installmentOccurrences: InstallmentOccurrence[]
}

/**
 * Sum of liquid (non-card) account balances for the user, normalized to MXN.
 * Anchors the projected balance series — must agree with the Balance Total
 * card, so USD accounts are converted via the same exchange rate.
 */
export async function getLiquidBalance(userId: string): Promise<number> {
  const accounts = await prisma.financialAccount.findMany({
    where: { userId, isActive: true, deletedAt: null },
    select: { balance: true, currency: true },
  })
  const summary = await summarizeBalances(accounts)
  return summary.total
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

  const [startBalance, bills, installments] = await Promise.all([
    getLiquidBalance(userId),
    listActiveBills(userId),
    listActiveInstallments(userId),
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

  // Expand pending installments into concrete occurrences inside the window.
  const installmentOccurrences: InstallmentOccurrence[] = []
  for (const inst of installments) {
    const dates = expandInstallmentsToOccurrences(inst, start, end)
    for (const { number, date } of dates) {
      installmentOccurrences.push({
        date: format(date, "yyyy-MM-dd"),
        installmentId: inst.id,
        name: inst.name,
        amount: inst.installmentAmount,
        kind: inst.kind,
        installmentNumber: number,
        totalInstallments: inst.totalInstallments,
        fromAccountName: inst.fromAccount?.name ?? null,
        creditCardName: inst.creditCard?.name ?? null,
      })
    }
  }

  // Bucket occurrences by day (bills + installments treated as outflows).
  const byDay = new Map<string, { in: number; out: number }>()
  for (const occ of occurrences) {
    const slot = byDay.get(occ.date) ?? { in: 0, out: 0 }
    if (occ.isIncome) slot.in += occ.amount
    else slot.out += occ.amount
    byDay.set(occ.date, slot)
  }
  for (const occ of installmentOccurrences) {
    const slot = byDay.get(occ.date) ?? { in: 0, out: 0 }
    slot.out += occ.amount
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

  return { startBalance, days, occurrences, installmentOccurrences }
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
