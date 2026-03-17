interface IsrCalculation {
  totalIncome: number
  totalDeductions: number
  taxableBase: number
  lowerLimit: number
  surplus: number
  surplusRate: number
  surplusTax: number
  fixedFee: number
  grossIsr: number
  totalWithheld: number
  previousPayments: number
  isrPayable: number
  isrInFavor: number
  isAnnual: boolean
}

interface IsrCalculationCardProps {
  calculation: IsrCalculation | null
  year: number
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function IsrCalculationCard({ calculation, year }: IsrCalculationCardProps) {
  if (!calculation) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
        Ejecuta el cálculo de ISR para ver el desglose.
      </div>
    )
  }

  const rows = [
    { label: "Ingresos acumulados", value: calculation.totalIncome, bold: true },
    { label: "(-) Deducciones autorizadas", value: calculation.totalDeductions, negative: true },
    { label: "= Base gravable", value: calculation.taxableBase, bold: true },
    null, // separator
    { label: "Límite inferior", value: calculation.lowerLimit },
    { label: "Excedente s/ límite inferior", value: calculation.surplus },
    { label: `Tasa (${calculation.surplusRate.toFixed(2)}%)`, value: calculation.surplusTax },
    { label: "(+) Cuota fija", value: calculation.fixedFee },
    { label: "= ISR causado", value: calculation.grossIsr, bold: true },
    null, // separator
    { label: "(-) ISR retenido", value: calculation.totalWithheld, negative: true },
    ...(calculation.previousPayments > 0
      ? [{ label: "(-) Pagos provisionales previos", value: calculation.previousPayments, negative: true }]
      : []),
    null, // separator
    ...(calculation.isrPayable > 0
      ? [{ label: "= ISR a pagar", value: calculation.isrPayable, bold: true, highlight: "red" as const }]
      : []),
    ...(calculation.isrInFavor > 0
      ? [{ label: "= ISR a favor", value: calculation.isrInFavor, bold: true, highlight: "green" as const }]
      : []),
    ...(calculation.isrPayable === 0 && calculation.isrInFavor === 0
      ? [{ label: "= Sin saldo", value: 0, bold: true }]
      : []),
  ]

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
          Desglose ISR {calculation.isAnnual ? `Anual ${year}` : "Acumulado"}
        </h3>
      </div>
      <div className="p-4">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((row, idx) => {
              if (row === null) {
                return <tr key={`sep-${idx}`}><td colSpan={2} className="py-1"><hr className="border-gray-100 dark:border-gray-700" /></td></tr>
              }
              const highlightClass = row.highlight === "red"
                ? "text-red-600 dark:text-red-400"
                : row.highlight === "green"
                ? "text-green-600 dark:text-green-400"
                : ""
              return (
                <tr key={row.label}>
                  <td className={`py-1 text-gray-600 dark:text-gray-300 ${row.bold ? "font-medium" : ""} ${highlightClass}`}>
                    {row.label}
                  </td>
                  <td className={`py-1 text-right ${row.bold ? "font-bold" : "font-medium"} ${highlightClass || (row.negative ? "text-blue-600 dark:text-blue-400" : "text-gray-900 dark:text-white")}`}>
                    {formatMXN(row.value)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
