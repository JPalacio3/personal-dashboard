import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import {
  getUpcomingOccurrences,
  projectCashFlow,
} from "@/lib/finance/cashflow"
import { computeSafeToSpend } from "@/lib/finance/safe-to-spend"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import FinanceCalendar from "@/components/finance/calendar/FinanceCalendar"
import UpcomingBillsList from "@/components/finance/calendar/UpcomingBillsList"
import SafeToSpendCard from "@/components/finance/SafeToSpendCard"

export default async function FinanceCalendarPage() {
  const user = await requireAuth()

  const now = new Date()
  const calendarStart = startOfWeek(startOfMonth(now), { weekStartsOn: 1 })
  const calendarEnd = endOfWeek(endOfMonth(now), { weekStartsOn: 1 })

  const [accountCount, cardCount, walletCount, billCount, projection, upcoming, safeToSpend] = await Promise.all([
    prisma.financialAccount.count({ where: { userId: user.id, isActive: true } }),
    prisma.creditCard.count({ where: { userId: user.id, isActive: true } }),
    prisma.onchainWallet.count({ where: { userId: user.id } }),
    prisma.recurringBill.count({ where: { userId: user.id, isActive: true, deletedAt: null } }),
    projectCashFlow(user.id, calendarStart, calendarEnd),
    getUpcomingOccurrences(user.id, 30),
    computeSafeToSpend(user.id),
  ])

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Calendario de Cash Flow</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Bills, ingresos esperados y balance proyectado por día.
          </p>
        </div>

        <FinanceModeTabs
          accountCount={accountCount}
          cardCount={cardCount}
          walletCount={walletCount}
          billCount={billCount}
        />

        {accountCount > 0 && (
          <div className="mb-6">
            <SafeToSpendCard data={safeToSpend} compact />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <FinanceCalendar initialProjection={projection} />
          </div>
          <div>
            <UpcomingBillsList occurrences={upcoming} />
          </div>
        </div>
      </div>
    </div>
  )
}
