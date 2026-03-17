"use client"

interface MonthlyCalc {
  period: Date
  isAnnual: boolean
  totalIncome: number
  totalDeductions: number
  taxableBase: number
  grossIsr: number
  totalWithheld: number
  previousPayments: number
  isrPayable: number
  isrInFavor: number
}

interface IsrMonthlyBreakdownProps {
  calculations: MonthlyCalc[]
  year: number
}

const MONTH_NAMES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
]

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n)
}

export default function IsrMonthlyBreakdown({ calculations, year }: IsrMonthlyBreakdownProps) {
  const monthly = calculations.filter((c) => !c.isAnnual).sort(
    (a, b) => new Date(a.period).getTime() - new Date(b.period).getTime()
  )
  const annual = calculations.find((c) => c.isAnnual)

  if (monthly.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8 text-center text-sm text-gray-500 dark:text-gray-400">
        Ejecuta el cálculo de ISR para ver el desglose mensual.
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
          ISR Provisional Mensual — {year}
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
              <th className="text-left px-3 py-2 font-medium">Mes</th>
              <th className="text-right px-3 py-2 font-medium">Ingreso Acum.</th>
              <th className="text-right px-3 py-2 font-medium">Deducciones</th>
              <th className="text-right px-3 py-2 font-medium">Base Gravable</th>
              <th className="text-right px-3 py-2 font-medium">ISR Causado</th>
              <th className="text-right px-3 py-2 font-medium">Retenciones</th>
              <th className="text-right px-3 py-2 font-medium">Pagos Prev.</th>
              <th className="text-right px-3 py-2 font-medium">A Pagar</th>
            </tr>
          </thead>
          <tbody>
            {monthly.map((calc) => {
              const month = new Date(calc.period).getMonth()
              return (
                <tr key={calc.period.toString()} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                  <td className="px-3 py-2 font-medium text-gray-700 dark:text-gray-300">{MONTH_NAMES[month]}</td>
                  <td className="px-3 py-2 text-right text-gray-900 dark:text-white">{formatMXN(calc.totalIncome)}</td>
                  <td className="px-3 py-2 text-right text-gray-600 dark:text-gray-400">{formatMXN(calc.totalDeductions)}</td>
                  <td className="px-3 py-2 text-right text-gray-900 dark:text-white">{formatMXN(calc.taxableBase)}</td>
                  <td className="px-3 py-2 text-right text-orange-600 dark:text-orange-400">{formatMXN(calc.grossIsr)}</td>
                  <td className="px-3 py-2 text-right text-blue-600 dark:text-blue-400">{formatMXN(calc.totalWithheld)}</td>
                  <td className="px-3 py-2 text-right text-gray-500 dark:text-gray-400">{formatMXN(calc.previousPayments)}</td>
                  <td className={`px-3 py-2 text-right font-medium ${calc.isrPayable > 0 ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>
                    {calc.isrPayable > 0 ? formatMXN(calc.isrPayable) : calc.isrInFavor > 0 ? `-${formatMXN(calc.isrInFavor)}` : formatMXN(0)}
                  </td>
                </tr>
              )
            })}
          </tbody>
          {annual && (
            <tfoot>
              <tr className="bg-gray-50 dark:bg-gray-700/30 font-medium text-sm">
                <td className="px-3 py-2 text-gray-700 dark:text-gray-200">Anual</td>
                <td className="px-3 py-2 text-right text-gray-900 dark:text-white">{formatMXN(annual.totalIncome)}</td>
                <td className="px-3 py-2 text-right text-gray-600 dark:text-gray-300">{formatMXN(annual.totalDeductions)}</td>
                <td className="px-3 py-2 text-right text-gray-900 dark:text-white">{formatMXN(annual.taxableBase)}</td>
                <td className="px-3 py-2 text-right text-orange-600 dark:text-orange-400">{formatMXN(annual.grossIsr)}</td>
                <td className="px-3 py-2 text-right text-blue-600 dark:text-blue-400">{formatMXN(annual.totalWithheld)}</td>
                <td className="px-3 py-2 text-right text-gray-500 dark:text-gray-400">—</td>
                <td className={`px-3 py-2 text-right font-bold ${annual.isrPayable > 0 ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"}`}>
                  {annual.isrPayable > 0 ? formatMXN(annual.isrPayable) : annual.isrInFavor > 0 ? `-${formatMXN(annual.isrInFavor)}` : formatMXN(0)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}
