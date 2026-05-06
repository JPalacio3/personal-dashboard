"use client"

import { useState } from "react"
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  isToday,
  addMonths,
  subMonths,
} from "date-fns"
import { es } from "date-fns/locale"
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline"
import { Dumbbell, Footprints, Bike, Waves } from "lucide-react"

interface CalendarWorkout {
  id: string
  name: string
  type: "GYM" | "SWIMMING" | "RUNNING" | "CYCLING"
  date: string | Date
}

const TYPE_ICONS = {
  GYM: Dumbbell,
  RUNNING: Footprints,
  CYCLING: Bike,
  SWIMMING: Waves,
} as const

const TYPE_COLORS: Record<CalendarWorkout["type"], string> = {
  GYM: "bg-blue-500",
  RUNNING: "bg-emerald-500",
  CYCLING: "bg-amber-500",
  SWIMMING: "bg-cyan-500",
}

const TYPE_LABELS: Record<CalendarWorkout["type"], string> = {
  GYM: "Gimnasio",
  RUNNING: "Carrera",
  CYCLING: "Ciclismo",
  SWIMMING: "Natación",
}

interface WorkoutCalendarProps {
  workouts: CalendarWorkout[]
}

export default function WorkoutCalendar({ workouts }: WorkoutCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date())

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd })

  const getDayWorkouts = (day: Date): CalendarWorkout[] =>
    workouts.filter((w) => isSameDay(new Date(w.date), day))

  const weekDays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
  const selectedDayWorkouts = selectedDay ? getDayWorkouts(selectedDay) : []

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
          aria-label="Mes anterior"
        >
          <ChevronLeftIcon className="h-5 w-5 text-gray-600 dark:text-gray-400" />
        </button>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white capitalize">
          {format(currentMonth, "MMMM yyyy", { locale: es })}
        </h3>
        <button
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md"
          aria-label="Mes siguiente"
        >
          <ChevronRightIcon className="h-5 w-5 text-gray-600 dark:text-gray-400" />
        </button>
      </div>

      <div className="grid grid-cols-7 mb-1">
        {weekDays.map((d) => (
          <div
            key={d}
            className="text-center text-xs font-medium text-gray-500 dark:text-gray-400 py-1"
          >
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px">
        {days.map((day) => {
          const dayWorkouts = getDayWorkouts(day)
          const isCurrentMonth = isSameMonth(day, currentMonth)
          const isSelected = selectedDay && isSameDay(day, selectedDay)
          const today = isToday(day)
          // Pick up to 3 unique types for dot rendering
          const uniqueTypes = Array.from(new Set(dayWorkouts.map((w) => w.type))).slice(0, 4)
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`relative h-12 flex flex-col items-center justify-start pt-1 rounded-md text-sm transition
                ${!isCurrentMonth ? "text-gray-300 dark:text-gray-600" : "text-gray-700 dark:text-gray-300"}
                ${today ? "bg-emerald-100 dark:bg-emerald-900/30 font-bold text-emerald-700 dark:text-emerald-300" : ""}
                ${isSelected ? "ring-2 ring-emerald-500" : ""}
                ${isCurrentMonth && !today ? "hover:bg-gray-100 dark:hover:bg-gray-700" : ""}
              `}
            >
              <span className="text-sm">{format(day, "d")}</span>
              {uniqueTypes.length > 0 && (
                <div className="absolute bottom-1 flex gap-0.5">
                  {uniqueTypes.map((t) => (
                    <span key={t} className={`h-1.5 w-1.5 rounded-full ${TYPE_COLORS[t]}`} />
                  ))}
                </div>
              )}
            </button>
          )
        })}
      </div>

      {/* Selected day detail */}
      {selectedDay && (
        <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300 capitalize mb-2">
            {format(selectedDay, "EEEE, d 'de' MMMM yyyy", { locale: es })}
          </p>
          {selectedDayWorkouts.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Sin entrenamientos este día
            </p>
          ) : (
            <ul className="space-y-1.5">
              {selectedDayWorkouts.map((w) => {
                const Icon = TYPE_ICONS[w.type]
                return (
                  <li
                    key={w.id}
                    className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                  >
                    <span
                      className={`flex items-center justify-center h-6 w-6 rounded-md text-white ${TYPE_COLORS[w.type]}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex-1">{w.name}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {TYPE_LABELS[w.type]}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
