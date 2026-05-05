"use client"

interface Split {
  splitNumber: number
  distance: number
  duration: number // seconds
  pace?: number | null
  avgHeartRate?: number | null
  elevationGain?: number | null
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

function formatPace(pace: number | null | undefined): string {
  if (pace === null || pace === undefined) return "—"
  const m = Math.floor(pace)
  const s = Math.round((pace - m) * 60)
  return `${m}:${s.toString().padStart(2, "0")}`
}

interface SplitsTableProps {
  splits: Split[]
  unit?: "km" | "m"
}

export default function SplitsTable({ splits, unit = "km" }: SplitsTableProps) {
  if (splits.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Sin splits registrados.
      </p>
    )
  }

  const fastestPace = splits
    .map((s) => s.pace)
    .filter((p): p is number => p !== null && p !== undefined && p > 0)
    .reduce<number | null>((min, p) => (min === null || p < min ? p : min), null)

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 text-left">
          <tr>
            <th className="py-2 pr-3 font-medium">#</th>
            <th className="py-2 pr-3 font-medium">Distancia</th>
            <th className="py-2 pr-3 font-medium">Tiempo</th>
            <th className="py-2 pr-3 font-medium">Pace</th>
            <th className="py-2 pr-3 font-medium">FC</th>
            <th className="py-2 pr-3 font-medium">Desnivel</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {splits.map((s) => {
            const isFastest = s.pace !== null && s.pace !== undefined && s.pace === fastestPace
            return (
              <tr
                key={s.splitNumber}
                className={isFastest ? "bg-emerald-50 dark:bg-emerald-900/10" : ""}
              >
                <td className="py-2 pr-3 font-mono text-gray-900 dark:text-white">
                  {s.splitNumber}
                </td>
                <td className="py-2 pr-3">
                  {s.distance.toFixed(unit === "km" ? 2 : 0)} {unit}
                </td>
                <td className="py-2 pr-3 font-mono">{formatDuration(s.duration)}</td>
                <td className="py-2 pr-3 font-mono">
                  {formatPace(s.pace)}
                  {isFastest && (
                    <span className="ml-1 text-xs text-emerald-600 dark:text-emerald-400">★</span>
                  )}
                </td>
                <td className="py-2 pr-3">
                  {s.avgHeartRate ? `${s.avgHeartRate} bpm` : "—"}
                </td>
                <td className="py-2 pr-3">
                  {s.elevationGain && s.elevationGain > 0 ? `${s.elevationGain.toFixed(0)} m` : "—"}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
