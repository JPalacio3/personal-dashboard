import { addMonths, differenceInCalendarDays, endOfMonth, startOfDay, startOfMonth } from "date-fns"
import { prisma } from "@/lib/db/prisma"
import { getLiquidBalance, projectCashFlow } from "@/lib/finance/cashflow"

export interface SafeToSpendBreakdown {
  liquidBalance: number
  upcomingBillsTotal: number
  monthlyBudgetLimit: number
  monthlyBudgetSpent: number
  monthlyBudgetRemaining: number
  daysRemainingInMonth: number
  liquidCap: number
  budgetCap: number | null
  effectiveCap: number
  hasBudget: boolean
}

export interface SafeToSpendResult {
  available: number
  breakdown: SafeToSpendBreakdown
}

/**
 * Daily allowance the user can spend today without breaking either:
 *  1. Liquid coverage of upcoming bills until end of month
 *  2. Total monthly budget remaining (if any budget exists)
 *
 * Algorithm (matches plan A3):
 *   liquidCap     = liquidBalance − upcomingBillsTotal (expense bills, today → end of month)
 *   budgetCap     = Σ max(0, budget.limit − budget.spent) for current month
 *   effectiveCap  = hasBudget ? min(liquidCap, budgetCap) : liquidCap
 *   available     = max(0, effectiveCap / daysRemainingInMonth)
 */
export async function computeSafeToSpend(userId: string): Promise<SafeToSpendResult> {
  const today = startOfDay(new Date())
  const monthEnd = endOfMonth(today)
  const monthStart = startOfMonth(today)
  const nextMonthStart = addMonths(monthStart, 1)

  const [liquidBalance, projection, budgets] = await Promise.all([
    getLiquidBalance(userId),
    projectCashFlow(userId, today, monthEnd),
    prisma.budget.findMany({
      where: {
        userId,
        deletedAt: null,
        month: { gte: monthStart, lt: nextMonthStart },
      },
      select: { limit: true, spent: true },
    }),
  ])

  const upcomingBillsTotal = projection.days.reduce((sum, d) => sum + d.expectedOut, 0)

  const monthlyBudgetLimit = budgets.reduce((sum, b) => sum + b.limit, 0)
  const monthlyBudgetSpent = budgets.reduce((sum, b) => sum + b.spent, 0)
  const monthlyBudgetRemaining = budgets.reduce(
    (sum, b) => sum + Math.max(0, b.limit - b.spent),
    0,
  )

  // Inclusive of today: a 16-day month-end means 16 daily allowances.
  const daysRemainingInMonth = Math.max(1, differenceInCalendarDays(monthEnd, today) + 1)

  const liquidCap = liquidBalance - upcomingBillsTotal
  const hasBudget = budgets.length > 0
  const budgetCap = hasBudget ? monthlyBudgetRemaining : null
  const effectiveCap = hasBudget ? Math.min(liquidCap, monthlyBudgetRemaining) : liquidCap
  const available = Math.max(0, effectiveCap / daysRemainingInMonth)

  return {
    available,
    breakdown: {
      liquidBalance,
      upcomingBillsTotal,
      monthlyBudgetLimit,
      monthlyBudgetSpent,
      monthlyBudgetRemaining,
      daysRemainingInMonth,
      liquidCap,
      budgetCap,
      effectiveCap,
      hasBudget,
    },
  }
}
