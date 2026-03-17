"use client"

import { useState } from "react"
import { upsertFiscalProfile } from "@/app/dashboard/finance/fiscal/actions"
import { HelpTooltip } from "@/components/ui/HelpTooltip"

const REGIMES = [
  { value: "R605_SUELDOS", label: "605 — Sueldos y Salarios", desc: "Ingresos por trabajo subordinado" },
  { value: "R612_EMPRESARIAL", label: "612 — Actividad Empresarial", desc: "Negocio propio o profesional independiente" },
  { value: "R606_ARRENDAMIENTO", label: "606 — Arrendamiento", desc: "Ingresos por renta de inmuebles" },
  { value: "R607_ENAJENACION", label: "607 — Enajenación de Bienes", desc: "Venta de inmuebles u otros bienes" },
  { value: "R614_INTERESES", label: "614 — Intereses", desc: "Ingresos por intereses bancarios o inversiones" },
  { value: "R611_DIVIDENDOS", label: "611 — Dividendos", desc: "Ingresos por dividendos de sociedades" },
]

interface FiscalProfileSetupProps {
  existingProfile?: {
    regimes: string[]
    fiscalYear: number
    rfc: string | null
    arrendamientoMode: string | null
  } | null
}

export default function FiscalProfileSetup({ existingProfile }: FiscalProfileSetupProps) {
  const [selectedRegimes, setSelectedRegimes] = useState<string[]>(existingProfile?.regimes || [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleRegime = (value: string) => {
    setSelectedRegimes((prev) => {
      if (prev.includes(value)) return prev.filter((r) => r !== value)
      if (prev.length >= 3) return prev
      return [...prev, value]
    })
  }

  const showArrendamiento = selectedRegimes.includes("R606_ARRENDAMIENTO")

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (selectedRegimes.length === 0) {
      setError("Selecciona al menos un régimen fiscal")
      return
    }
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    // Add regimes manually since checkboxes may not be in formData correctly
    for (const r of selectedRegimes) {
      formData.append("regimes", r)
    }

    const result = await upsertFiscalProfile(formData)
    if (!result.success) {
      setError(result.error || "Error al guardar")
    }
    setLoading(false)
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
          {existingProfile ? "Editar Perfil Fiscal" : "Configurar Perfil Fiscal"}
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Selecciona tus regímenes fiscales activos para comenzar a registrar ingresos y deducciones.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Regímenes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Regímenes Fiscales (máx. 3)
              <HelpTooltip text="Selecciona los regímenes en los que tributas ante el SAT. Puedes elegir hasta 3 simultáneamente." />
            </label>
            <div className="space-y-2">
              {REGIMES.map((regime) => (
                <button
                  key={regime.value}
                  type="button"
                  onClick={() => toggleRegime(regime.value)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    selectedRegimes.includes(regime.value)
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-400"
                      : "border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500"
                  } ${
                    !selectedRegimes.includes(regime.value) && selectedRegimes.length >= 3
                      ? "opacity-50 cursor-not-allowed"
                      : ""
                  }`}
                  disabled={!selectedRegimes.includes(regime.value) && selectedRegimes.length >= 3}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                      selectedRegimes.includes(regime.value)
                        ? "border-blue-500 bg-blue-500"
                        : "border-gray-300 dark:border-gray-500"
                    }`}>
                      {selectedRegimes.includes(regime.value) && (
                        <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-sm text-gray-900 dark:text-white">{regime.label}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{regime.desc}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Año fiscal */}
          <div>
            <label htmlFor="fiscalYear" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Año Fiscal
              <HelpTooltip text="El ejercicio fiscal que deseas administrar." />
            </label>
            <select
              id="fiscalYear"
              name="fiscalYear"
              defaultValue={existingProfile?.fiscalYear || 2026}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
            >
              {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {/* RFC */}
          <div>
            <label htmlFor="rfc" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              RFC (opcional)
              <HelpTooltip text="Tu Registro Federal de Contribuyentes. Formato: XAXX010101000" />
            </label>
            <input
              id="rfc"
              name="rfc"
              type="text"
              defaultValue={existingProfile?.rfc || ""}
              placeholder="XAXX010101000"
              maxLength={13}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white uppercase placeholder:text-gray-400"
            />
          </div>

          {/* Modo arrendamiento */}
          {showArrendamiento && (
            <div>
              <label htmlFor="arrendamientoMode" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Modo de Deducción — Arrendamiento
                <HelpTooltip text="Deducción ciega del 35% automática, o gastos reales comprobados con CFDI." />
              </label>
              <select
                id="arrendamientoMode"
                name="arrendamientoMode"
                defaultValue={existingProfile?.arrendamientoMode || "BLIND_35"}
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-white"
              >
                <option value="BLIND_35">Deducción Ciega (35%)</option>
                <option value="REAL_EXPENSES">Gastos Reales Comprobados</option>
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || selectedRegimes.length === 0}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Guardando..." : existingProfile ? "Actualizar Perfil" : "Comenzar"}
          </button>
        </form>
      </div>
    </div>
  )
}
