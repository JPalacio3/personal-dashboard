import Link from "next/link"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import CreditCardList from "@/components/finance/cards/CreditCardList"
import FloatingActionButton from "@/components/ui/FloatingActionButton"
import Top3CardsWidget from "@/components/finance/cards/Top3CardsWidget"
import CreditCardOrganizer from "@/components/finance/cards/CreditCardOrganizer"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"

export default async function CardsPage() {
  const user = await requireAuth()

  const cards = await prisma.creditCard.findMany({
    where: {
      userId: user.id,
      isActive: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  })

  return (
    <div className="p-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Tarjetas de Credito</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">Administra tus tarjetas y ve cuando conviene comprar</p>
        </div>

        <FinanceModeTabs cardCount={cards.length} />

        {cards.length > 0 && (
          <>
            <div className="mb-6">
              <Top3CardsWidget />
            </div>

            <section className="mb-6">
              <div className="flex items-end justify-between mb-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Optimizer de pagos
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Las {cards.length > 3 ? "3" : cards.length} tarjetas más urgentes.{" "}
                    <Link href="/dashboard/finance/cards/organizer" className="text-emerald-600 dark:text-emerald-400 underline">
                      Ver todas y simular intereses
                    </Link>
                  </p>
                </div>
              </div>
              <CreditCardOrganizer cards={cards} compact />
            </section>
          </>
        )}

        <CreditCardList cards={cards} />

        {/* FAB */}
        <FloatingActionButton href="/dashboard/finance/cards/new" title="Nueva Tarjeta" />
      </div>
    </div>
  )
}
