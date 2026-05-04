"use client"

import { useEffect, useMemo, useState } from "react"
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
  parseISO,
} from "date-fns"
import { es } from "date-fns/locale"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowDownIcon,
  ArrowUpIcon,
} from "@heroicons/react/24/outline"
import type {
  BillOccurrence,
  CashflowProjection,
  InstallmentOccurrence,
} from "@/lib/finance/cashflow"
import DayDetailDrawer from "./DayDetailDrawer"

interface FinanceCalendarProps {
  initialProjection: CashflowProjection
  compact?: boolean
}

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
})

export default function FinanceCalendar({ initialProjection, compact = false }: FinanceCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [projection, setProjection] = useState<CashflowProjection>(initialProjection)
  const [loading, setLoading] = useState(false)
  const [selectedDay, setSelectedDay] = useState<Date | null>(null)

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 })

  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd })

  // Fetch projection when the month changes (skip the initial render — we already have it).
  useEffect(() => {
    const from = format(calendarStart, "yyyy-MM-dd")
    const to = format(calendarEnd, "yyyy-MM-dd")
    let cancelled = false

    const load = async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/finance/cashflow?from=${from}&to=${to}`, { cache: "no-store" })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data: CashflowProjection = await res.json()
        if (!cancelled) setProjection(data)
      } catch (err) {
        console.error("Failed to load cashflow", err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMonth])

  const dayMap = useMemo(() => {
    const m = new Map<string, (typeof projection.days)[number]>()
    for (const d of projection.days) m.set(d.date, d)
    return m
  }, [projection])

  const occurrencesByDay = useMemo(() => {
    const m = new Map<string, BillOccurrence[]>()
    for (const occ of projection.occurrences) {
      const list = m.get(occ.date) ?? []
      list.push(occ)
      m.set(occ.date, list)
    }
    return m
  }, [projection])

  const installmentsByDay = useMemo(() => {
    const m = new Map<string, InstallmentOccurrence[]>()
    for (const occ of projection.installmentOccurrences ?? []) {
      const list = m.get(occ.date) ?? []
      list.push(occ)
      m.set(occ.date, list)
    }
    return m
  }, [projection])

  const handleDayClick = (day: Date) => {
    setSelectedDay(day)
  }

  const weekDays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
  const cellHeight = compact ? "min-h-[44px]" : "min-h-[68px] sm:min-h-[88px]"
  const padding = compact ? "p-3" : "p-4 sm:p-6"

  const selectedKey = selectedDay ? format(selectedDay, "yyyy-MM-dd") : null
  const selectedDayData = selectedKey ? dayMap.get(selectedKey) : undefined
  const selectedDayBills = selectedKey ? occurrencesByDay.get(selectedKey) ?? [] : []
  const selectedDayInstallments = selectedKey ? installmentsByDay.get(selectedKey) ?? [] : []

  return (
    <>
      <div className={`bg-white dark:bg-gray-800 rounded-lg shadow ${padding}`}>
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
            aria-label="Mes anterior"
          >
            <ChevronLeftIcon className="h-5 w-5 text-gray-600 dark:text-gray-400" />
          </button>
          <div className="flex flex-col items-center">
            <h3 className={`${compact ? "text-sm" : "text-lg"} font-semibold text-gray-900 dark:text-white capitalize`}>
              {format(currentMonth, "MMMM yyyy", { locale: es })}
            </h3>
            {!compact && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Balance inicial: {fmtMXN.format(projection.startBalance)}
                {loading && <span className="ml-2 italic">actualizando…</span>}
              </p>
            )}
          </div>
          <button
            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition"
            aria-label="Mes siguiente"
          >
            <ChevronRightIcon className="h-5 w-5 text-gray-600 dark:text-gray-400" />
          </button>
        </div>

        <div className="grid grid-cols-7 mb-2">
          {weekDays.map((day) => (
            <div key={day} className="text-center text-xs font-medium text-gray-500 dark:text-gray-400 py-1">
              {compact ? day[0] : day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const key = format(day, "yyyy-MM-dd")
            const data = dayMap.get(key)
            const dayBills = occurrencesByDay.get(key) ?? []
            const isCurrentMonth = isSameMonth(day, currentMonth)
            const isSelected = selectedDay && isSameDay(day, selectedDay)
            const today = isToday(day)
            const net = (data?.expectedIn ?? 0) - (data?.expectedOut ?? 0)
            const projectedBalance = data?.projectedBalance
            const isNegativeProjection = projectedBalance != null && projectedBalance < 0

            // Background tint (paleta neutra):
            // - rojo suave si projectedBalance < 0
            // - verde suave si día neto > 0 (más ingresos que gastos)
            // - sin color si día neutro
            let bgClass = ""
            if (isCurrentMonth && isNegativeProjection) {
              bgClass = "bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700"
            } else if (isCurrentMonth && net > 0 && dayBills.length > 0) {
              bgClass = "bg-emerald-50 dark:bg-emerald-900/15 border-emerald-200 dark:border-emerald-800"
            } else if (isCurrentMonth && net < 0 && dayBills.length > 0) {
              bgClass = "bg-rose-50 dark:bg-rose-900/10 border-rose-200 dark:border-rose-800/60"
            }

            return (
              <button
                key={day.toISOString()}
                onClick={() => handleDayClick(day)}
                className={`
                  relative ${cellHeight} ${compact ? "p-1" : "p-1.5 sm:p-2"} rounded-lg text-left transition border
                  ${!isCurrentMonth ? "text-gray-300 dark:text-gray-600 border-transparent" : "border-gray-100 dark:border-gray-700"}
                  ${bgClass}
                  ${today ? "ring-1 ring-emerald-400 dark:ring-emerald-500" : ""}
                  ${isSelected ? "ring-2 ring-emerald-500" : ""}
                  ${isCurrentMonth ? "hover:bg-gray-50 dark:hover:bg-gray-750" : ""}
                `}
              >
                <div className="flex items-start justify-between">
                  <span
                    className={`text-xs sm:text-sm ${today ? "font-bold text-emerald-700 dark:text-emerald-300" : ""}`}
                  >
                    {format(day, "d")}
                  </span>
                  {isCurrentMonth && dayBills.length > 0 && !compact && (
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">
                      {dayBills.length}
                    </span>
                  )}
                </div>

                {isCurrentMonth && !compact && (data?.expectedIn || data?.expectedOut) ? (
                  <div className="mt-1 space-y-0.5">
                    {data.expectedIn > 0 && (
                      <div className="flex items-center gap-0.5 text-[10px] sm:text-xs text-emerald-600 dark:text-emerald-400">
                        <ArrowUpIcon className="h-2.5 w-2.5" />
                        <span className="truncate">{fmtMXN.format(data.expectedIn)}</span>
                      </div>
                    )}
                    {data.expectedOut > 0 && (
                      <div className="flex items-center gap-0.5 text-[10px] sm:text-xs text-rose-600 dark:text-rose-400">
                        <ArrowDownIcon className="h-2.5 w-2.5" />
                        <span className="truncate">{fmtMXN.format(data.expectedOut)}</span>
                      </div>
                    )}
                  </div>
                ) : null}

                {isCurrentMonth && !compact && projectedBalance != null && (
                  <div
                    className={`absolute bottom-1 right-1.5 text-[10px] font-medium ${
                      isNegativeProjection
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-gray-400 dark:text-gray-500"
                    }`}
                  >
                    {fmtMXN.format(projectedBalance)}
                  </div>
                )}

                {isCurrentMonth && compact && dayBills.length > 0 && (
                  <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 flex gap-0.5">
                    {dayBills.slice(0, 3).map((b, i) => (
                      <span
                        key={i}
                        className={`h-1 w-1 rounded-full ${
                          b.isIncome ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {!compact && (
          <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-gray-500 dark:text-gray-400">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-emerald-200 dark:bg-emerald-900/40" /> Día neto +
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-rose-200 dark:bg-rose-900/30" /> Día neto −
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded bg-amber-200 dark:bg-amber-900/40" /> Proyección negativa
            </span>
          </div>
        )}
      </div>

      <DayDetailDrawer
        open={selectedDay != null}
        onClose={() => setSelectedDay(null)}
        date={selectedDay}
        startBalance={projection.startBalance}
        dayData={selectedDayData ?? null}
        bills={selectedDayBills}
        installments={selectedDayInstallments}
      />
    </>
  )
}

export function parseProjectionDate(date: string): Date {
  return parseISO(date)
}
