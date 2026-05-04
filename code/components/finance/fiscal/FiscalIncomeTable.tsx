"use client"

import { useState } from "react"
import { deleteFiscalIncome } from "@/app/dashboard/finance/fiscal/actions"
import type { TaxRegime, FiscalIncomeSource } from "@prisma/client"

const REGIME_LABELS: Record<string, string> = {
  R605_SUELDOS: "Sueldos",
  R612_EMPRESARIAL: "Empresarial",
  R606_ARRENDAMIENTO: "Arrendamiento",
  R607_ENAJENACION: "Enajenación",
  R614_INTERESES: "Intereses",
  R611_DIVIDENDOS: "Dividendos",
}

const SOURCE_BADGES: Record<string, { label: string; className: string }> = {
  MANUAL: { label: "Manual", className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
  TRANSACTION: { label: "Transacción", className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" },
  ONCHAIN: { label: "OnChain", className: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300" },
}

interface FiscalIncomeRow {
  id: string
  regime: TaxRegime
  source: FiscalIncomeSource
  description: string
  grossAmount: number
  isrWithheld: number
  netAmount: number
  payerName: string | null
  period: Date
}

interface FiscalIncomeTableProps {
  incomes: FiscalIncomeRow[]
  activeRegimes: TaxRegime[]
  onEdit: (income: FiscalIncomeRow) => void
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function FiscalIncomeTable({ incomes, activeRegimes, onEdit }: FiscalIncomeTableProps) {
  const [filterRegime, setFilterRegime] = useState<string>("all")
  const [filterMonth, setFilterMonth] = useState<string>("all")
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const formatPeriodKey = (period: Date) => {
    const d = new Date(period)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
  }

  const months = Array.from(new Set(incomes.map((i) => formatPeriodKey(i.period)))).sort()

  const filtered = incomes.filter((i) => {
    if (filterRegime !== "all" && i.regime !== filterRegime) return false
    if (filterMonth !== "all" && formatPeriodKey(i.period) !== filterMonth) return false
    return true
  })

  const totalGross = filtered.reduce((s, i) => s + i.grossAmount, 0)
  const totalWithheld = filtered.reduce((s, i) => s + i.isrWithheld, 0)

  const handleDelete = async (id: string) => {
    if (!confirm("¿Eliminar este ingreso?")) return
    setDeletingId(id)
    await deleteFiscalIncome(id)
    setDeletingId(null)
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            Cédula de Ingresos ({filtered.length})
          </h3>
          <div className="flex gap-2 ml-auto">
            <select
              value={filterRegime}
              onChange={(e) => setFilterRegime(e.target.value)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-2 py-1 text-xs text-gray-700 dark:text-gray-300"
            >
              <option value="all">Todos los regímenes</option>
              {activeRegimes.map((r) => (
                <option key={r} value={r}>{REGIME_LABELS[r] || r}</option>
              ))}
            </select>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-2 py-1 text-xs text-gray-700 dark:text-gray-300"
            >
              <option value="all">Todos los meses</option>
              {months.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
          No hay ingresos registrados
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
                <th className="text-left px-4 py-2 font-medium">Periodo</th>
                <th className="text-left px-4 py-2 font-medium">Descripción</th>
                <th className="text-left px-4 py-2 font-medium">Régimen</th>
                <th className="text-left px-4 py-2 font-medium">Fuente</th>
                <th className="text-right px-4 py-2 font-medium">Bruto</th>
                <th className="text-right px-4 py-2 font-medium">ISR Ret.</th>
                <th className="text-right px-4 py-2 font-medium">Neto</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((income) => {
                const source = SOURCE_BADGES[income.source] || SOURCE_BADGES.MANUAL
                return (
                  <tr key={income.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400">
                      {new Date(income.period).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", year: "numeric", month: "short" })}
                    </td>
                    <td className="px-4 py-2.5 text-gray-900 dark:text-white">
                      <div>{income.description}</div>
                      {income.payerName && (
                        <div className="text-xs text-gray-400">{income.payerName}</div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400 text-xs">
                      {REGIME_LABELS[income.regime]}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${source.className}`}>
                        {source.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-gray-900 dark:text-white">
                      {formatMXN(income.grossAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-blue-600 dark:text-blue-400">
                      {formatMXN(income.isrWithheld)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-600 dark:text-gray-300">
                      {formatMXN(income.netAmount)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => onEdit(income)}
                          className="text-xs text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => handleDelete(income.id)}
                          disabled={deletingId === income.id}
                          className="text-xs text-gray-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50"
                        >
                          {deletingId === income.id ? "..." : "Eliminar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="bg-gray-50 dark:bg-gray-700/30 font-medium">
                <td colSpan={4} className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400">Total</td>
                <td className="px-4 py-2 text-right text-sm text-gray-900 dark:text-white">{formatMXN(totalGross)}</td>
                <td className="px-4 py-2 text-right text-sm text-blue-600 dark:text-blue-400">{formatMXN(totalWithheld)}</td>
                <td className="px-4 py-2 text-right text-sm text-gray-600 dark:text-gray-300">{formatMXN(totalGross - totalWithheld)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
