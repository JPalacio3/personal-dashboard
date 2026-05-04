interface InstallmentProgressBarProps {
  paid: number
  total: number
  className?: string
}

/**
 * Visual progress for an installment plan: paid / total.
 * Color steps:
 *   < 50%  → violet (default)
 *   50-99% → emerald
 *   100%   → emerald-700
 */
export default function InstallmentProgressBar({
  paid,
  total,
  className = "",
}: InstallmentProgressBarProps) {
  const safeTotal = Math.max(1, total)
  const ratio = Math.min(1, Math.max(0, paid / safeTotal))
  const percent = Math.round(ratio * 100)

  let barClass = "bg-violet-500 dark:bg-violet-400"
  if (paid >= total) barClass = "bg-emerald-700 dark:bg-emerald-500"
  else if (ratio >= 0.5) barClass = "bg-emerald-500 dark:bg-emerald-400"

  return (
    <div className={className}>
      <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 mb-1">
        <span>
          {paid} / {total} pagadas
        </span>
        <span className="font-medium">{percent}%</span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div
          className={`h-full ${barClass} transition-all`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
