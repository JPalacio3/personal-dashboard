import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { calculateTotalBalance } from "@/lib/finance/account-utils"
import { projectCashFlow } from "@/lib/finance/cashflow"
import { computeSafeToSpend } from "@/lib/finance/safe-to-spend"
import TransactionList from "@/components/finance/TransactionList"
import FloatingActionButton from "@/components/ui/FloatingActionButton"
import Top3CardsWidget from "@/components/finance/cards/Top3CardsWidget"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import FinanceCalendar from "@/components/finance/calendar/FinanceCalendar"
import SafeToSpendCard from "@/components/finance/SafeToSpendCard"
import AccountBalanceSummary from "@/components/finance/accounts/AccountBalanceSummary"

export default async function FinancePage() {
  const user = await requireAuth()

  const now = new Date()
  const calStart = startOfWeek(startOfMonth(now), { weekStartsOn: 1 })
  const calEnd = endOfWeek(endOfMonth(now), { weekStartsOn: 1 })

  const [transactions, accountCount, cardCount, billCount, balance, projection, safeToSpend] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId: user.id },
      include: {
        typeItem: true,
        categoryItem: true,
        fiscalIncome: { select: { id: true } },
      },
      orderBy: { date: "desc" },
    }),
    prisma.financialAccount.count({
      where: { userId: user.id, isActive: true },
    }),
    prisma.creditCard.count({
      where: { userId: user.id, isActive: true },
    }),
    prisma.recurringBill.count({
      where: { userId: user.id, isActive: true, deletedAt: null },
    }),
    calculateTotalBalance(user.id),
    projectCashFlow(user.id, calStart, calEnd),
    computeSafeToSpend(user.id),
  ])

  const hasBills = billCount > 0
  const hasFinanceData = accountCount > 0

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Finanzas</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">Administra tus transacciones, cuentas e inversiones</p>
          </div>
        </div>

        <FinanceModeTabs
          accountCount={accountCount}
          cardCount={cardCount}
          billCount={billCount}
        />

        {/* Safe-to-Spend hero card */}
        {hasFinanceData && (
          <div className="mb-4">
            <SafeToSpendCard data={safeToSpend} />
          </div>
        )}

        {/* Summary Widgets */}
        {(accountCount > 0 || cardCount > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {accountCount > 0 && (
              <AccountBalanceSummary balance={balance} variant="compact" />
            )}
            {cardCount > 0 && (
              <Top3CardsWidget />
            )}
          </div>
        )}

        {hasBills && (
          <div className="mb-6">
            <FinanceCalendar initialProjection={projection} compact />
          </div>
        )}

        <TransactionList transactions={transactions} />

        {/* FAB */}
        <FloatingActionButton href="/dashboard/finance/new" title="Nueva Transaccion" color="bg-green-600 hover:bg-green-700" />
      </div>
    </div>
  )
}
