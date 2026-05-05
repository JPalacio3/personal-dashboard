"use client"

import { TrophyIcon, BoltIcon } from "@heroicons/react/24/outline"

interface PersonalRecordsData {
  maxWeight: number | null
  maxWeightUnit?: string | null
  maxWeightDate: string | null
  maxVolume: number
  maxVolumeDate: string | null
  maxReps: number
  maxRepsDate: string | null
  oneRm?: number | null
  oneRmFormula?: string | null
  oneRmDate?: string | null
}

interface PersonalRecordsCardProps {
  records: PersonalRecordsData | null
  visible: boolean
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—"
  return new Date(dateStr).toLocaleDateString("es-MX", {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export default function PersonalRecordsCard({ records, visible }: PersonalRecordsCardProps) {
  if (!visible || !records) return null

  const hasRecords =
    records.maxWeight !== null ||
    records.maxVolume > 0 ||
    records.maxReps > 0 ||
    (records.oneRm !== null && records.oneRm !== undefined)

  if (!hasRecords) {
    return (
      <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-center text-gray-500 dark:text-gray-400">
        Sin records personales aún
      </div>
    )
  }

  return (
    <div className="bg-yellow-50 dark:bg-yellow-900/10 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        <TrophyIcon className="h-5 w-5 text-yellow-500" />
        <h3 className="font-semibold text-gray-900 dark:text-white">Records Personales</h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {records.oneRm !== null && records.oneRm !== undefined && (
          <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-emerald-200 dark:border-emerald-700">
            <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
              <BoltIcon className="h-3.5 w-3.5 text-emerald-500" />
              1RM estimado
            </div>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
              {Math.round(records.oneRm * 10) / 10} kg
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {formatDate(records.oneRmDate)}
              {records.oneRmFormula ? ` · ${records.oneRmFormula.toLowerCase()}` : ""}
            </p>
          </div>
        )}

        {records.maxWeight !== null && (
          <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-yellow-200 dark:border-yellow-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Peso Máximo</p>
            <p className="text-xl font-bold text-yellow-700 dark:text-yellow-300">
              {records.maxWeight} {records.maxWeightUnit ?? "kg"}
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {formatDate(records.maxWeightDate)}
            </p>
          </div>
        )}

        {records.maxVolume > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-yellow-200 dark:border-yellow-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Volumen Máximo</p>
            <p className="text-xl font-bold text-yellow-700 dark:text-yellow-300">
              {Math.round(records.maxVolume)} kg
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {formatDate(records.maxVolumeDate)}
            </p>
          </div>
        )}

        {records.maxReps > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-yellow-200 dark:border-yellow-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Reps Máximas</p>
            <p className="text-xl font-bold text-yellow-700 dark:text-yellow-300">
              {records.maxReps}
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
              {formatDate(records.maxRepsDate)}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
