import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import {
  getNextInstallmentDate,
  getRemainingBalance,
  listActiveInstallments,
} from "@/lib/finance/installments"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import InstallmentList from "@/components/finance/debts/InstallmentList"
import FloatingActionButton from "@/components/ui/FloatingActionButton"

export default async function DebtsPage() {
  const user = await requireAuth()

  const [accountCount, cardCount, walletCount, billCount, installments] = await Promise.all([
    prisma.financialAccount.count({ where: { userId: user.id, isActive: true } }),
    prisma.creditCard.count({ where: { userId: user.id, isActive: true } }),
    prisma.onchainWallet.count({ where: { userId: user.id } }),
    prisma.recurringBill.count({
      where: { userId: user.id, isActive: true, deletedAt: null },
    }),
    listActiveInstallments(user.id),
  ])

  const enriched = installments.map((inst) => ({
    ...inst,
    nextPaymentDate: getNextInstallmentDate(inst),
    remainingBalance: getRemainingBalance(inst),
  }))

  const totalRemaining = enriched.reduce((sum, i) => sum + i.remainingBalance, 0)

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Deudas a plazos</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Meses sin intereses, BNPL y préstamos personales con seguimiento de pagos.
          </p>
          {totalRemaining > 0 && (
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
              Saldo pendiente total:{" "}
              <span className="font-semibold text-gray-900 dark:text-white">
                ${totalRemaining.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN
              </span>
            </p>
          )}
        </div>

        <FinanceModeTabs
          accountCount={accountCount}
          cardCount={cardCount}
          walletCount={walletCount}
          billCount={billCount}
          installmentCount={enriched.length}
        />

        <InstallmentList installments={enriched} />

        <FloatingActionButton href="/dashboard/finance/debts/new" title="Nueva deuda" />
      </div>
    </div>
  )
}
