import type { TaxRegime } from "@prisma/client"

const REGIME_LABELS: Record<string, string> = {
  R605_SUELDOS: "605 — Sueldos",
  R612_EMPRESARIAL: "612 — Empresarial",
  R606_ARRENDAMIENTO: "606 — Arrendamiento",
  R607_ENAJENACION: "607 — Enajenación",
  R614_INTERESES: "614 — Intereses",
  R611_DIVIDENDOS: "611 — Dividendos",
}

const REGIME_COLORS: Record<string, string> = {
  R605_SUELDOS: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  R612_EMPRESARIAL: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  R606_ARRENDAMIENTO: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
  R607_ENAJENACION: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  R614_INTERESES: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  R611_DIVIDENDOS: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
}

interface FiscalProfileCardProps {
  profile: {
    regimes: TaxRegime[]
    fiscalYear: number
    rfc: string | null
    arrendamientoMode: string | null
  }
  onEdit: () => void
}

export default function FiscalProfileCard({ profile, onEdit }: FiscalProfileCardProps) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Perfil Fiscal {profile.fiscalYear}</h3>
        <button
          onClick={onEdit}
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
        >
          Editar
        </button>
      </div>
      <div className="flex flex-wrap gap-2 mb-2">
        {profile.regimes.map((r) => (
          <span
            key={r}
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${REGIME_COLORS[r] || "bg-gray-100 text-gray-700"}`}
          >
            {REGIME_LABELS[r] || r}
          </span>
        ))}
      </div>
      <div className="flex gap-4 text-xs text-gray-500 dark:text-gray-400">
        {profile.rfc && <span>RFC: {profile.rfc}</span>}
        {profile.arrendamientoMode && (
          <span>Arrendamiento: {profile.arrendamientoMode === "BLIND_35" ? "Ciega 35%" : "Gastos Reales"}</span>
        )}
      </div>
    </div>
  )
}
