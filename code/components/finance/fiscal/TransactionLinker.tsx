"use client"

import { useState } from "react"
import { linkTransactionToIncome } from "@/app/dashboard/finance/fiscal/actions"
import type { TaxRegime } from "@prisma/client"

const REGIME_LABELS: Record<string, string> = {
  R605_SUELDOS: "605 — Sueldos",
  R612_EMPRESARIAL: "612 — Empresarial",
  R606_ARRENDAMIENTO: "606 — Arrendamiento",
  R607_ENAJENACION: "607 — Enajenación",
  R614_INTERESES: "614 — Intereses",
  R611_DIVIDENDOS: "611 — Dividendos",
}

interface AvailableTransaction {
  id: string
  description: string | null
  amount: number
  date: Date
  categoryName?: string
}

interface TransactionLinkerProps {
  transactions: AvailableTransaction[]
  activeRegimes: TaxRegime[]
  onClose: () => void
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function TransactionLinker({ transactions, activeRegimes, onClose }: TransactionLinkerProps) {
  const [selectedTx, setSelectedTx] = useState<string>("")
  const [regime, setRegime] = useState<string>(activeRegimes[0] || "")
  const [period, setPeriod] = useState<string>(new Date().toISOString().slice(0, 7))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTx || !regime) return
    setLoading(true)
    setError(null)

    const formData = new FormData()
    formData.set("period", period)

    const result = await linkTransactionToIncome(selectedTx, regime, formData)
    if (result.success) {
      onClose()
    } else {
      setError(result.error || "Error")
    }
    setLoading(false)
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Vincular Transacción</h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {transactions.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No hay transacciones de ingreso disponibles para vincular.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Transacción</label>
            <select
              value={selectedTx}
              onChange={(e) => setSelectedTx(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            >
              <option value="">Seleccionar...</option>
              {transactions.map((tx) => (
                <option key={tx.id} value={tx.id}>
                  {new Date(tx.date).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })} — {tx.description || "Sin descripción"} — {formatMXN(tx.amount)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Régimen</label>
              <select
                value={regime}
                onChange={(e) => setRegime(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
              >
                {activeRegimes.map((r) => (
                  <option key={r} value={r}>{REGIME_LABELS[r] || r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Periodo</label>
              <input
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium py-2 px-4 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !selectedTx}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
            >
              {loading ? "Vinculando..." : "Vincular"}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
