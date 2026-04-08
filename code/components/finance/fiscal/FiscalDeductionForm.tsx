"use client"

import { useState } from "react"
import { createFiscalDeduction, updateFiscalDeduction } from "@/app/dashboard/finance/fiscal/actions"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"
import type { TaxRegime } from "@prisma/client"

interface DeductionCategory {
  id: string
  name: string
  slug: string
  icon: string | null
  metadata: { regimes?: string[]; capType?: string; capValue?: number } | null
}

interface FiscalDeductionFormProps {
  categories: DeductionCategory[]
  activeRegimes: TaxRegime[]
  editingDeduction?: {
    id: string
    categoryId: string
    regime: string | null
    description: string
    amount: number
    receiptNumber: string | null
    payeeName: string | null
    payeeRfc: string | null
    period: Date
  } | null
  onClose: () => void
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

export default function FiscalDeductionForm({ categories, activeRegimes, editingDeduction, onClose }: FiscalDeductionFormProps) {
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasChanges, setHasChanges] = useState(false)
  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(hasChanges)
  const [selectedCategory, setSelectedCategory] = useState<string>(editingDeduction?.categoryId || "")
  const [selectedRegime, setSelectedRegime] = useState<string>(editingDeduction?.regime || "")

  // Filter categories based on selected regime
  const filteredCategories = categories.filter((cat) => {
    const meta = cat.metadata as { regimes?: string[] } | null
    if (!meta?.regimes || meta.regimes.length === 0) return true // personal = all
    if (!selectedRegime) return true
    return meta.regimes.includes(selectedRegime)
  })

  const selectedCat = categories.find((c) => c.id === selectedCategory)
  const catMeta = selectedCat?.metadata as { capType?: string; capValue?: number } | null

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)

    const result = editingDeduction
      ? await updateFiscalDeduction(editingDeduction.id, formData)
      : await createFiscalDeduction(formData)

    if (result.success) {
      onClose()
    } else {
      setError(result.error || "Error")
    }
    setLoading(false)
  }

  const defaultPeriod = editingDeduction
    ? new Date(editingDeduction.period).toISOString().slice(0, 7)
    : new Date().toISOString().slice(0, 7)

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {editingDeduction ? "Editar Deducción" : "Nueva Deducción"}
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
        {/* Régimen (filtro) */}
        <div>
          <label htmlFor="regime" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Régimen (opcional)
            <HelpTooltip text="Si la deducción es específica de un régimen, selecciónalo. Las deducciones personales aplican a todos." />
          </label>
          <select
            id="regime"
            name="regime"
            value={selectedRegime}
            onChange={(e) => { setSelectedRegime(e.target.value); setSelectedCategory("") }}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
          >
            <option value="">Personal (aplica a todos)</option>
            {activeRegimes.map((r) => (
              <option key={r} value={r}>{r.replace("R", "").replace("_", " — ")}</option>
            ))}
          </select>
        </div>

        {/* Categoría */}
        <div>
          <label htmlFor="categoryId" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Categoría
            <HelpTooltip text="Tipo de deducción fiscal. Las categorías disponibles dependen del régimen seleccionado." />
          </label>
          <select
            id="categoryId"
            name="categoryId"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            required
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
          >
            <option value="">Seleccionar categoría...</option>
            {filteredCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
          {catMeta?.capType && catMeta.capValue != null && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              Tope: {catMeta.capType === "fixed" ? formatMXN(catMeta.capValue) :
                     catMeta.capType === "umas" ? `${catMeta.capValue} UMA(s) anual` :
                     catMeta.capType === "income_pct" ? `${(catMeta.capValue * 100).toFixed(0)}% de ingresos` :
                     catMeta.capType === "salary_pct" ? `${(catMeta.capValue * 100).toFixed(0)}% del salario` :
                     ""}
            </p>
          )}
        </div>

        {/* Descripción */}
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Descripción
            <HelpTooltip text="Descripción del gasto deducible (ej: Consulta médica Dr. López)." />
          </label>
          <input
            id="description"
            name="description"
            type="text"
            required
            defaultValue={editingDeduction?.description || ""}
            placeholder="Consulta médica, pago de predial..."
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
          />
        </div>

        {/* Monto + Factura */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Monto
              <HelpTooltip text="Monto deducible del CFDI." />
            </label>
            <input
              id="amount"
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              defaultValue={editingDeduction?.amount || ""}
              placeholder="0.00"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="receiptNumber" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              No. Factura
              <HelpTooltip text="Número o UUID de la factura/CFDI (opcional)." />
            </label>
            <input
              id="receiptNumber"
              name="receiptNumber"
              type="text"
              defaultValue={editingDeduction?.receiptNumber || ""}
              placeholder="UUID o folio"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Proveedor */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="payeeName" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Proveedor
              <HelpTooltip text="Nombre del proveedor o emisor del CFDI (opcional)." />
            </label>
            <input
              id="payeeName"
              name="payeeName"
              type="text"
              defaultValue={editingDeduction?.payeeName || ""}
              placeholder="Dr. López, Hospital ABC..."
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-400"
            />
          </div>
          <div>
            <label htmlFor="payeeRfc" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              RFC Proveedor
              <HelpTooltip text="RFC del proveedor (opcional)." />
            </label>
            <input
              id="payeeRfc"
              name="payeeRfc"
              type="text"
              defaultValue={editingDeduction?.payeeRfc || ""}
              placeholder="XXX010101XXX"
              maxLength={13}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white uppercase placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Periodo */}
        <div>
          <label htmlFor="period" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Periodo
            <HelpTooltip text="Mes al que corresponde esta deducción." />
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
            {loading ? "Guardando..." : editingDeduction ? "Actualizar" : "Agregar Deducción"}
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
