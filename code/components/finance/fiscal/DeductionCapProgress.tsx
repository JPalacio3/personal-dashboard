"use client"

interface CategoryProgress {
  slug: string
  name: string
  used: number
  limit: number | null
  remaining: number | null
  percentage: number
}

interface DeductionCapProgressProps {
  categories: CategoryProgress[]
  globalUsed: number
  globalCap: number
  globalPercentage: number
}

function formatMXN(n: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n)
}

function ProgressBar({ percentage, color }: { percentage: number; color: string }) {
  return (
    <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${color}`}
        style={{ width: `${Math.min(100, percentage)}%` }}
      />
    </div>
  )
}

export default function DeductionCapProgress({ categories, globalUsed, globalCap, globalPercentage }: DeductionCapProgressProps) {
  const categoriesWithLimits = categories.filter((c) => c.limit !== null && c.used > 0)

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
      <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
        Capacidad de Deducción
      </h3>

      {/* Global cap */}
      <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-700/30 rounded-lg">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Tope Global Personal</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {formatMXN(globalUsed)} / {formatMXN(globalCap)}
          </span>
        </div>
        <ProgressBar
          percentage={globalPercentage}
          color={globalPercentage > 90 ? "bg-red-500" : globalPercentage > 70 ? "bg-amber-500" : "bg-blue-500"}
        />
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
          Restante: {formatMXN(Math.max(0, globalCap - globalUsed))} ({(100 - globalPercentage).toFixed(1)}%)
        </p>
      </div>

      {/* Per-category */}
      {categoriesWithLimits.length > 0 ? (
        <div className="space-y-3">
          {categoriesWithLimits.map((cat) => (
            <div key={cat.slug}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-gray-600 dark:text-gray-300">{cat.name}</span>
                <span className="text-xs text-gray-400">
                  {formatMXN(cat.used)} / {formatMXN(cat.limit!)}
                </span>
              </div>
              <ProgressBar
                percentage={cat.percentage}
                color={cat.percentage >= 100 ? "bg-red-500" : cat.percentage > 80 ? "bg-amber-500" : "bg-green-500"}
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-gray-400 dark:text-gray-500">
          Agrega deducciones con límite para ver el progreso por categoría.
        </p>
      )}
    </div>
  )
}
