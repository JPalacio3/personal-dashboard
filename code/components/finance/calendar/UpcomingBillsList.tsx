import { differenceInCalendarDays, format, parseISO, startOfDay } from "date-fns"
import { es } from "date-fns/locale"
import Link from "next/link"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarDaysIcon,
} from "@heroicons/react/24/outline"
import type { BillOccurrence } from "@/lib/finance/cashflow"

interface UpcomingBillsListProps {
  occurrences: BillOccurrence[]
}

interface Bucket {
  label: string
  windowDays: number
  items: BillOccurrence[]
}

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
})

export default function UpcomingBillsList({ occurrences }: UpcomingBillsListProps) {
  const today = startOfDay(new Date())

  // Group occurrences into 7 / 14 / 30 day windows.
  const buckets: Bucket[] = [
    { label: "Próximos 7 días", windowDays: 7, items: [] },
    { label: "8 a 14 días", windowDays: 14, items: [] },
    { label: "15 a 30 días", windowDays: 30, items: [] },
  ]

  let totalIn = 0
  let totalOut = 0

  for (const occ of occurrences) {
    const days = differenceInCalendarDays(parseISO(occ.date), today)
    if (days < 0 || days > 30) continue
    if (occ.isIncome) totalIn += occ.amount
    else totalOut += occ.amount

    if (days <= 7) buckets[0].items.push(occ)
    else if (days <= 14) buckets[1].items.push(occ)
    else buckets[2].items.push(occ)
  }

  const net = totalIn - totalOut

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4 sm:p-6 space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <CalendarDaysIcon className="h-4 w-4 text-emerald-500" />
          Próximos pagos
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Bills proyectados para los próximos 30 días.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
          <p className="text-[9px] uppercase text-emerald-700 dark:text-emerald-400">Ingresos</p>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {fmtMXN.format(totalIn)}
          </p>
        </div>
        <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-900/20">
          <p className="text-[9px] uppercase text-rose-700 dark:text-rose-400">Egresos</p>
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
            {fmtMXN.format(totalOut)}
          </p>
        </div>
        <div
          className={`p-2 rounded-lg ${
            net < 0 ? "bg-amber-50 dark:bg-amber-900/20" : "bg-gray-50 dark:bg-gray-800/60"
          }`}
        >
          <p
            className={`text-[9px] uppercase ${
              net < 0 ? "text-amber-700 dark:text-amber-400" : "text-gray-500 dark:text-gray-400"
            }`}
          >
            Neto
          </p>
          <p
            className={`text-xs font-semibold ${
              net < 0
                ? "text-amber-700 dark:text-amber-300"
                : "text-gray-900 dark:text-white"
            }`}
          >
            {net >= 0 ? "+" : ""}
            {fmtMXN.format(net)}
          </p>
        </div>
      </div>

      {buckets.every((b) => b.items.length === 0) ? (
        <div className="text-center py-6 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
            No hay bills proyectados para los próximos 30 días.
          </p>
          <Link
            href="/dashboard/finance/bills/new"
            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            Crear bill recurrente →
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {buckets.map((bucket) =>
            bucket.items.length === 0 ? null : (
              <div key={bucket.label}>
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                  {bucket.label}
                </h4>
                <ul className="space-y-1.5">
                  {bucket.items.map((occ) => {
                    const days = differenceInCalendarDays(parseISO(occ.date), today)
                    const Icon = occ.isIncome ? ArrowUpIcon : ArrowDownIcon
                    const colorClass = occ.isIncome
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                    const dayLabel =
                      days === 0 ? "Hoy" : days === 1 ? "Mañana" : `en ${days} días`

                    return (
                      <li
                        key={`${occ.billId}-${occ.date}`}
                        className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-gray-900 dark:text-white truncate">
                            {occ.icon ? <span className="mr-1">{occ.icon}</span> : null}
                            {occ.name}
                          </p>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">
                            {format(parseISO(occ.date), "d MMM", { locale: es })} · {dayLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Icon className={`h-3 w-3 ${colorClass}`} />
                          <span className={`text-xs font-medium ${colorClass}`}>
                            {fmtMXN.format(occ.amount)}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  )
}
