import {
  computeNoInterestPayment,
  getUtilization,
  simulateMinimumPaymentInterest,
} from "@/lib/finance/cc-optimizer"
import PaymentOptimizerCard from "./PaymentOptimizerCard"

interface OrganizerCard {
  id: string
  name: string
  color: string | null
  creditLimit: number
  currentBalance: number
  annualInterestRate: number
  cutoffDay: number
  paymentDay: number
  minimumPaymentRate: number
  lastStatementBalance: number | null
  lastStatementDate: Date | null
}

interface CreditCardOrganizerProps {
  cards: OrganizerCard[]
  compact?: boolean // when true, show only the 3 most urgent
}

export default function CreditCardOrganizer({ cards, compact = false }: CreditCardOrganizerProps) {
  if (cards.length === 0) return null

  const today = new Date()

  const enriched = cards.map((card) => {
    const utilization = getUtilization(card.currentBalance, card.creditLimit)
    const payment = computeNoInterestPayment(card, today)
    const sim = simulateMinimumPaymentInterest(card, 12)
    return { card, utilization, payment, totalMinPaymentInterest: sim.totalInterest }
  })

  // Sort by urgency: fewer days until payment first, then higher utilization.
  enriched.sort((a, b) => {
    if (a.payment.daysUntilPayment !== b.payment.daysUntilPayment) {
      return a.payment.daysUntilPayment - b.payment.daysUntilPayment
    }
    return b.utilization.ratio - a.utilization.ratio
  })

  const visible = compact ? enriched.slice(0, 3) : enriched

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {visible.map(({ card, utilization, payment, totalMinPaymentInterest }) => (
        <PaymentOptimizerCard
          key={card.id}
          card={card}
          utilization={utilization}
          payment={payment}
          totalMinPaymentInterest={totalMinPaymentInterest}
        />
      ))}
    </div>
  )
}
