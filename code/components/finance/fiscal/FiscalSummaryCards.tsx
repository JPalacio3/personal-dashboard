"use client"

import type { TaxRegime } from "@prisma/client"

const REGIME_LABELS: Record<string, string> = {
  R605_SUELDOS: "Sueldos",
  R612_EMPRESARIAL: "Empresarial",
  R606_ARRENDAMIENTO: "Arrendamiento",
  R607_ENAJENACION: "Enajenación",
  R614_INTERESES: "Intereses",
  R611_DIVIDENDOS: "Dividendos",
}

interface IncomeByRegime {
  regime: TaxRegime
  total: number
}

interface FiscalSummaryCardsProps {
  totalIncome: number
  incomeByRegime: IncomeByRegime[]
  totalWithheld: number
  estimatedIsr: number
  balance: number // negative = a favor, positive = a cargo
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function FiscalSummaryCards({
  totalIncome,
  incomeByRegime,
  totalWithheld,
  estimatedIsr,
  balance,
}: FiscalSummaryCardsProps) {
  const cards = [
    {
      label: "Ingreso Acumulado",
      value: formatMXN(totalIncome),
      sub: incomeByRegime.map((r) => `${REGIME_LABELS[r.regime] || r.regime}: ${formatMXN(r.total)}`).join(" | "),
      color: "text-gray-900 dark:text-white",
    },
    {
      label: "ISR Retenido",
      value: formatMXN(totalWithheld),
      sub: "Retenciones acumuladas",
      color: "text-blue-600 dark:text-blue-400",
    },
    {
      label: "ISR Causado Estimado",
      value: formatMXN(estimatedIsr),
      sub: "Según tabla Anexo 8",
      color: "text-orange-600 dark:text-orange-400",
    },
    {
      label: balance <= 0 ? "Saldo a Favor" : "Saldo a Cargo",
      value: formatMXN(Math.abs(balance)),
      sub: balance <= 0 ? "ISR pagado en exceso" : "ISR pendiente de pago",
      color: balance <= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400",
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4"
        >
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{card.label}</p>
          <p className={`text-base sm:text-xl font-bold ${card.color} truncate`} title={card.value}>{card.value}</p>
          {card.sub && (
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 truncate" title={card.sub}>
              {card.sub}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
