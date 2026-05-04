import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { getNextDueDate, listActiveBills } from "@/lib/finance/bills"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import BillList from "@/components/finance/bills/BillList"
import FloatingActionButton from "@/components/ui/FloatingActionButton"

export default async function BillsPage() {
  const user = await requireAuth()

  const [accountCount, cardCount, walletCount, bills] = await Promise.all([
    prisma.financialAccount.count({ where: { userId: user.id, isActive: true } }),
    prisma.creditCard.count({ where: { userId: user.id, isActive: true } }),
    prisma.onchainWallet.count({ where: { userId: user.id } }),
    listActiveBills(user.id),
  ])

  const enriched = bills.map((bill) => ({
    ...bill,
    nextDueDate: getNextDueDate(bill),
  }))

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Bills recurrentes</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Suscripciones, renta, servicios e ingresos fijos. Recordatorios y proyecciones.
          </p>
        </div>

        <FinanceModeTabs accountCount={accountCount} cardCount={cardCount} walletCount={walletCount} billCount={bills.length} />

        <BillList bills={enriched} />

        <FloatingActionButton href="/dashboard/finance/bills/new" title="Nuevo bill" />
      </div>
    </div>
  )
}
