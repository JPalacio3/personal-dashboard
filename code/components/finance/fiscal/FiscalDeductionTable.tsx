"use client"

import { useState } from "react"
import { deleteFiscalDeduction } from "@/app/dashboard/finance/fiscal/actions"

interface DeductionRow {
  id: string
  categoryId: string
  categoryName: string
  categoryIcon: string | null
  regime: string | null
  description: string
  amount: number
  receiptNumber: string | null
  payeeName: string | null
  payeeRfc: string | null
  period: Date
}

interface FiscalDeductionTableProps {
  deductions: DeductionRow[]
  onEdit: (deduction: DeductionRow) => void
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function FiscalDeductionTable({ deductions, onEdit }: FiscalDeductionTableProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Group by category
  const grouped = deductions.reduce<Record<string, { name: string; icon: string | null; items: DeductionRow[]; total: number }>>((acc, d) => {
    if (!acc[d.categoryId]) {
      acc[d.categoryId] = { name: d.categoryName, icon: d.categoryIcon, items: [], total: 0 }
    }
    acc[d.categoryId].items.push(d)
    acc[d.categoryId].total += d.amount
    return acc
  }, {})

  const totalDeductions = deductions.reduce((s, d) => s + d.amount, 0)

  const handleDelete = async (id: string) => {
    if (!confirm("¿Eliminar esta deducción?")) return
    setDeletingId(id)
    await deleteFiscalDeduction(id)
    setDeletingId(null)
  }

  if (deductions.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-8 text-center text-sm text-gray-500 dark:text-gray-400">
        No hay deducciones registradas
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700">
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            Deducciones ({deductions.length})
          </h3>
          <span className="text-sm font-bold text-gray-900 dark:text-white">
            Total: {formatMXN(totalDeductions)}
          </span>
        </div>
      </div>

      <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
        {Object.entries(grouped).map(([catId, group]) => (
          <div key={catId}>
            {/* Category header */}
            <div className="px-4 py-2 bg-gray-50 dark:bg-gray-700/30 flex items-center justify-between">
              <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                {group.icon} {group.name}
              </span>
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                {formatMXN(group.total)}
              </span>
            </div>
            {/* Items */}
            {group.items.map((d) => (
              <div key={d.id} className="px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 dark:text-white truncate">{d.description}</p>
                  <div className="flex gap-2 text-xs text-gray-400">
                    {d.payeeName && <span>{d.payeeName}</span>}
                    {d.receiptNumber && <span>Factura: {d.receiptNumber}</span>}
                    <span>{new Date(d.period).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", year: "numeric", month: "short" })}</span>
                  </div>
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-white whitespace-nowrap">
                  {formatMXN(d.amount)}
                </span>
                <div className="flex gap-1">
                  <button
                    onClick={() => onEdit(d)}
                    className="text-xs text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(d.id)}
                    disabled={deletingId === d.id}
                    className="text-xs text-gray-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50"
                  >
                    {deletingId === d.id ? "..." : "Eliminar"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
