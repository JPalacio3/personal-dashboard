"use client"

import { Fragment, useMemo, useState } from "react"
import {
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isToday,
  subDays,
  addDays,
} from "date-fns"
import { es } from "date-fns/locale"
import { volumeIntensity, type DailyActivity } from "@/lib/workouts/streaks"

interface WorkoutHeatmapProps {
  /** Array of days with activity in [startDate, endDate]. Days without activity may be omitted. */
  activity: DailyActivity[]
  /** Window length in days (default: 365). */
  daysBack?: number
}

const COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-gray-100 dark:bg-gray-800",
  1: "bg-emerald-200 dark:bg-emerald-900/40",
  2: "bg-emerald-400 dark:bg-emerald-700",
  3: "bg-emerald-500 dark:bg-emerald-600",
  4: "bg-emerald-700 dark:bg-emerald-400",
}

interface DayCell {
  date: Date
  key: string // YYYY-MM-DD UTC
  intensity: 0 | 1 | 2 | 3 | 4
  activity: DailyActivity | null
}

export default function WorkoutHeatmap({ activity, daysBack = 365 }: WorkoutHeatmapProps) {
  const [hovered, setHovered] = useState<DayCell | null>(null)

  const { weeks, monthLabels } = useMemo(() => {
    const today = new Date()
    const start = startOfWeek(subDays(today, daysBack), { weekStartsOn: 1 })
    const end = endOfWeek(today, { weekStartsOn: 1 })
    const days = eachDayOfInterval({ start, end })

    const byKey = new Map(activity.map((a) => [a.date, a]))

    const cells: DayCell[] = days.map((d) => {
      const utcKey = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
        .toISOString()
        .slice(0, 10)
      const a = byKey.get(utcKey) ?? null
      const intensity = a
        ? volumeIntensity(a.gymVolumeKg, a.cardioMinutes > 0 && a.gymVolumeKg === 0)
        : 0
      return { date: d, key: utcKey, intensity, activity: a }
    })

    // Group into weeks (columns), each with 7 days (Mon-Sun)
    const weeks: DayCell[][] = []
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7))
    }

    // Month labels: show on the first week where a new month starts
    const monthLabels: Array<{ index: number; label: string }> = []
    let lastMonth = -1
    weeks.forEach((week, i) => {
      const firstDay = week[0]
      if (firstDay.date.getMonth() !== lastMonth) {
        lastMonth = firstDay.date.getMonth()
        monthLabels.push({
          index: i,
          label: format(firstDay.date, "MMM", { locale: es }),
        })
      }
    })

    return { weeks, monthLabels }
  }, [activity, daysBack])

  const weekDays = ["L", "M", "X", "J", "V", "S", "D"]

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto pb-2">
        <div className="inline-block min-w-fit">
          {/* Month labels row */}
          <div
            className="grid mb-1"
            style={{
              gridTemplateColumns: `auto repeat(${weeks.length}, minmax(0, 12px))`,
              gap: "2px",
            }}
          >
            <div />
            {weeks.map((_, i) => {
              const label = monthLabels.find((m) => m.index === i)
              return (
                <div
                  key={i}
                  className="text-[10px] text-gray-500 dark:text-gray-400 uppercase"
                >
                  {label?.label ?? ""}
                </div>
              )
            })}
          </div>

          {/* Day grid */}
          <div
            className="grid"
            style={{
              gridTemplateColumns: `auto repeat(${weeks.length}, minmax(0, 12px))`,
              gap: "2px",
            }}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
              <Fragment key={dow}>
                <div className="text-[10px] text-gray-500 dark:text-gray-400 pr-2 leading-3 h-3">
                  {dow % 2 === 1 ? weekDays[dow] : ""}
                </div>
                {weeks.map((week, wi) => {
                  const cell = week[dow]
                  if (!cell) {
                    return <div key={`empty-${wi}-${dow}`} className="w-3 h-3" />
                  }
                  const isFuture = cell.date > new Date()
                  const today = isToday(cell.date)
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onMouseEnter={() => setHovered(cell)}
                      onMouseLeave={() => setHovered(null)}
                      className={`w-3 h-3 rounded-sm ${COLORS[cell.intensity]} ${
                        today ? "ring-1 ring-emerald-500" : ""
                      } ${isFuture ? "opacity-30" : ""}`}
                      aria-label={cell.key}
                    />
                  )
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Tooltip / details */}
      <div className="min-h-[2.5rem] text-xs text-gray-600 dark:text-gray-400">
        {hovered ? (
          <span>
            <span className="font-medium text-gray-900 dark:text-white">
              {format(hovered.date, "d MMM yyyy", { locale: es })}
            </span>
            {hovered.activity ? (
              <>
                {" · "}
                {hovered.activity.workoutCount} workout
                {hovered.activity.workoutCount === 1 ? "" : "s"}
                {hovered.activity.gymVolumeKg > 0 &&
                  ` · ${hovered.activity.gymVolumeKg.toLocaleString()} kg volumen`}
                {hovered.activity.cardioMinutes > 0 &&
                  ` · ${hovered.activity.cardioMinutes} min cardio`}
              </>
            ) : (
              " · sin actividad"
            )}
          </span>
        ) : (
          <span>Pasa el cursor por un día para ver el detalle</span>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
        <span>Menos</span>
        {([0, 1, 2, 3, 4] as const).map((i) => (
          <span key={i} className={`w-3 h-3 rounded-sm ${COLORS[i]}`} />
        ))}
        <span>Más</span>
        <span className="ml-2 text-gray-400 dark:text-gray-500">
          (volumen total del día)
        </span>
      </div>
    </div>
  )
}

// Helper for callers that need to render a "future days" placeholder
export function nextDay(date: Date): Date {
  return addDays(date, 1)
}
