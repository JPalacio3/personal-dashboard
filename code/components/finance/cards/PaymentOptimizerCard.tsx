import Link from "next/link"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import {
  CreditCardIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline"
import type {
  NoInterestPayment,
  UtilizationInfo,
} from "@/lib/finance/cc-optimizer"

interface PaymentOptimizerCardProps {
  card: {
    id: string
    name: string
    color: string | null
    creditLimit: number
    currentBalance: number
    annualInterestRate: number
    paymentDay: number
    lastStatementDate: Date | null
  }
  utilization: UtilizationInfo
  payment: NoInterestPayment
  totalMinPaymentInterest: number // 12-month projection if paying only minimum
}

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
})

const LEVEL_BAR: Record<UtilizationInfo["level"], string> = {
  healthy: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
}
const LEVEL_TEXT: Record<UtilizationInfo["level"], string> = {
  healthy: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
}

export default function PaymentOptimizerCard({
  card,
  utilization,
  payment,
  totalMinPaymentInterest,
}: PaymentOptimizerCardProps) {
  const utilPct = Math.min(100, Math.round(utilization.ratio * 100))
  const accent = card.color ?? "#3B82F6"

  const dayLabel =
    payment.daysUntilPayment <= 0
      ? "hoy"
      : payment.daysUntilPayment === 1
        ? "mañana"
        : `en ${payment.daysUntilPayment} días`

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow border-l-4 p-4 space-y-3" style={{ borderLeftColor: accent }}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <CreditCardIcon className="h-5 w-5 text-gray-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{card.name}</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {fmtMXN.format(card.currentBalance)} / {fmtMXN.format(card.creditLimit)} ·{" "}
              {card.annualInterestRate.toFixed(1)}% CAT
            </p>
          </div>
        </div>
        {utilization.level === "danger" && (
          <ExclamationTriangleIcon className="h-5 w-5 text-rose-500 shrink-0" />
        )}
      </div>

      {/* Utilization bar */}
      <div>
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-gray-500 dark:text-gray-400">Utilización</span>
          <span className={`font-semibold ${LEVEL_TEXT[utilization.level]}`}>{utilPct}%</span>
        </div>
        <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
          <div
            className={`h-full ${LEVEL_BAR[utilization.level]} transition-all`}
            style={{ width: `${utilPct}%` }}
          />
        </div>
      </div>

      {/* No-interest payment countdown */}
      <div className="rounded-md bg-gray-50 dark:bg-gray-700/40 p-3">
        <p className="text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Para no generar intereses
        </p>
        <p className="text-base font-semibold text-gray-900 dark:text-white mt-0.5">
          Paga {fmtMXN.format(payment.amount)}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          antes del {format(payment.paymentDate, "d 'de' MMMM", { locale: es })} ({dayLabel})
        </p>
        {payment.source === "estimated" && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
            Estimado: aún no registras saldo de corte. Configúralo para precisión.
          </p>
        )}
      </div>

      {/* Minimum payment trap */}
      {totalMinPaymentInterest > 0 && (
        <div className="text-[11px] text-gray-500 dark:text-gray-400">
          Pagando sólo el mínimo: <span className="font-semibold text-rose-600 dark:text-rose-400">
            {fmtMXN.format(totalMinPaymentInterest)}
          </span>{" "}
          en intereses los próximos 12 meses.
        </div>
      )}

      <div className="flex gap-2">
        <Link
          href={`/dashboard/finance/new?creditCardId=${card.id}&type=payment`}
          className="flex-1 text-center text-xs font-medium px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition"
        >
          Pagar ahora
        </Link>
        <Link
          href={`/dashboard/finance/cards/${card.id}/edit`}
          className="text-xs font-medium px-3 py-2 rounded-md border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
        >
          Editar
        </Link>
      </div>
    </div>
  )
}
