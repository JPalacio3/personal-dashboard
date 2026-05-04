import { format } from "date-fns"
import { es } from "date-fns/locale"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { simulateMinimumPaymentInterest } from "@/lib/finance/cc-optimizer"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import CreditCardOrganizer from "@/components/finance/cards/CreditCardOrganizer"

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
})

export default async function CreditCardOrganizerPage() {
  const user = await requireAuth()

  const [accountCount, cardCount, walletCount, billCount, cards] = await Promise.all([
    prisma.financialAccount.count({ where: { userId: user.id, isActive: true } }),
    prisma.creditCard.count({ where: { userId: user.id, isActive: true } }),
    prisma.onchainWallet.count({ where: { userId: user.id } }),
    prisma.recurringBill.count({ where: { userId: user.id, isActive: true, deletedAt: null } }),
    prisma.creditCard.findMany({
      where: { userId: user.id, isActive: true, deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ])

  const simulations = cards.map((card) => ({
    card,
    sim: simulateMinimumPaymentInterest(card, 12),
  }))

  return (
    <div className="p-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Optimizer de Tarjetas</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Cuándo pagar, cuánto pagar y qué intereses evitas. Ordenado por urgencia.
          </p>
        </div>

        <FinanceModeTabs
          accountCount={accountCount}
          cardCount={cardCount}
          walletCount={walletCount}
          billCount={billCount}
        />

        {cards.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Aún no tienes tarjetas registradas.
            </p>
          </div>
        ) : (
          <>
            <CreditCardOrganizer cards={cards} />

            <div className="mt-10">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                Simulación: pagando sólo el mínimo (12 meses)
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Cuánto pagarías en intereses si solo abonas el mínimo cada mes.
              </p>

              <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-lg shadow">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-700/40 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="text-left px-4 py-2">Tarjeta</th>
                      <th className="text-right px-4 py-2">Saldo inicial</th>
                      <th className="text-right px-4 py-2">CAT</th>
                      <th className="text-right px-4 py-2">Mín %</th>
                      <th className="text-right px-4 py-2">Intereses 12 m</th>
                      <th className="text-right px-4 py-2">Saldo final</th>
                      <th className="text-right px-4 py-2">Meses a $0</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {simulations.map(({ card, sim }) => {
                      const last = sim.months[sim.months.length - 1]
                      const startBalance = card.lastStatementBalance ?? card.currentBalance
                      return (
                        <tr key={card.id}>
                          <td className="px-4 py-3 text-gray-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: card.color ?? "#3B82F6" }}
                              />
                              <span className="font-medium">{card.name}</span>
                            </div>
                            {card.lastStatementDate && (
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                Último corte:{" "}
                                {format(new Date(card.lastStatementDate), "d MMM yyyy", {
                                  locale: es,
                                })}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300">
                            {fmtMXN.format(startBalance)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300">
                            {card.annualInterestRate.toFixed(1)}%
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300">
                            {(card.minimumPaymentRate * 100).toFixed(1)}%
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                            {fmtMXN.format(sim.totalInterest)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300">
                            {fmtMXN.format(last?.endBalance ?? startBalance)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300">
                            {sim.monthsToZero ?? "+12"}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
