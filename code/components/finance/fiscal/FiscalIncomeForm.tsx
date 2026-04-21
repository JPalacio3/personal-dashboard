"use client"

import { useState } from "react"
import { createFiscalIncome, updateFiscalIncome } from "@/app/dashboard/finance/fiscal/actions"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"
import type { TaxRegime } from "@prisma/client"

const REGIME_LABELS: Record<string, string> = {
  R605_SUELDOS: "605 — Sueldos",
  R612_EMPRESARIAL: "612 — Empresarial",
  R606_ARRENDAMIENTO: "606 — Arrendamiento",
  R607_ENAJENACION: "607 — Enajenación",
  R614_INTERESES: "614 — Intereses",
  R611_DIVIDENDOS: "611 — Dividendos",
}

interface FiscalIncomeFormProps {
  activeRegimes: TaxRegime[]
  editingIncome?: {
    id: string
    regime: string
    description: string
    grossAmount: number
    isrWithheld: number
    payerName: string | null
    payerRfc: string | null
    period: Date
    date?: Date | null
  } | null
  onClose: () => void
}

export default function FiscalIncomeForm({ activeRegimes, editingIncome, onClose }: FiscalIncomeFormProps) {
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasChanges, setHasChanges] = useState(false)
  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(hasChanges)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)

    const result = editingIncome
      ? await updateFiscalIncome(editingIncome.id, formData)
      : await createFiscalIncome(formData)

    if (result.success) {
      onClose()
    } else {
      setError(result.error || "Error")
    }
    setLoading(false)
  }

  const defaultPeriod = editingIncome
    ? (() => {
        const d = new Date(editingIncome.period)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      })()
    : (() => {
        const d = new Date()
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      })()

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {editingIncome ? "Editar Ingreso" : "Nuevo Ingreso"}
        </h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form ref={formRef} onSubmit={handleSubmit} onChange={() => setHasChanges(true)} className="space-y-4">
        <input type="hidden" name="source" value="MANUAL" />

        {/* Régimen */}
        <div>
          <label htmlFor="regime" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Régimen
            <HelpTooltip text="Selecciona el régimen fiscal bajo el cual percibes este ingreso." />
          </label>
          <select
            id="regime"
            name="regime"
            defaultValue={editingIncome?.regime || activeRegimes[0]}
            required
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
          >
            {activeRegimes.map((r) => (
              <option key={r} value={r}>{REGIME_LABELS[r] || r}</option>
            ))}
          </select>
        </div>

        {/* Descripción */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Descripción
            <HelpTooltip text="Descripción breve del ingreso (ej: Nómina quincenal, Honorarios marzo)." />
          </label>
          <input
            id="description"
            name="description"
            type="text"
            required
            defaultValue={editingIncome?.description || ""}
            placeholder="Nómina quincenal, honorarios, renta..."
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
          />
        </div>

        {/* Monto bruto + ISR retenido */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="grossAmount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Monto Bruto
              <HelpTooltip text="Ingreso total antes de retenciones de ISR." />
            </label>
            <input
              id="grossAmount"
              name="grossAmount"
              type="number"
              step="0.01"
              min="0.01"
              required
              defaultValue={editingIncome?.grossAmount || ""}
              placeholder="0.00"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="isrWithheld" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              ISR Retenido
              <HelpTooltip text="Monto de ISR que ya te retuvieron en este pago. Si no aplica, deja en 0." />
            </label>
            <input
              id="isrWithheld"
              name="isrWithheld"
              type="number"
              step="0.01"
              min="0"
              defaultValue={editingIncome?.isrWithheld || 0}
              placeholder="0.00"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>
        </div>

        {/* Pagador */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="payerName" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Pagador (nombre)
              <HelpTooltip text="Nombre o razón social de quien te paga (opcional)." />
            </label>
            <input
              id="payerName"
              name="payerName"
              type="text"
              defaultValue={editingIncome?.payerName || ""}
              placeholder="Empresa SA de CV"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
            />
          </div>
          <div>
            <label htmlFor="payerRfc" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              RFC Pagador
              <HelpTooltip text="RFC del pagador para referencia (opcional)." />
            </label>
            <input
              id="payerRfc"
              name="payerRfc"
              type="text"
              defaultValue={editingIncome?.payerRfc || ""}
              placeholder="XXX010101XXX"
              maxLength={13}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white uppercase placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Periodo + Fecha */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="period" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Periodo
              <HelpTooltip text="Mes al que corresponde este ingreso para efectos del cálculo provisional de ISR." />
            </label>
            <input
              id="period"
              name="period"
              type="month"
              required
              defaultValue={defaultPeriod}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Fecha del ingreso
              <HelpTooltip text="Fecha específica en que se recibió el ingreso." />
            </label>
            <input
              id="date"
              name="date"
              type="date"
              defaultValue={
                editingIncome?.date
                  ? new Date(editingIncome.date).toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" })
                  : new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" })
              }
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => requestNavigation(onClose)}
            className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium py-2 px-4 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50"
          >
            {loading ? "Guardando..." : editingIncome ? "Actualizar" : "Agregar Ingreso"}
          </button>
        </div>

        <UnsavedChangesDialog
          open={showDialog}
          onConfirm={confirmNavigation}
          onCancel={cancelNavigation}
        />
      </form>
    </div>
  )
}
