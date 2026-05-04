"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { TrashIcon, PencilIcon, PauseIcon, PlayIcon, ArrowDownIcon, ArrowUpIcon } from "@heroicons/react/24/outline"
import { deleteBill, toggleBillActive } from "@/app/dashboard/finance/bills/actions"
import type { BillKind, RecurrenceFrequency } from "@prisma/client"

interface BillRowProps {
  bill: {
    id: string
    name: string
    kind: BillKind
    amount: number
    currency: string
    frequency: RecurrenceFrequency
    dayOfMonth: number | null
    dayOfWeek: number | null
    isAutoCharge: boolean
    isActive: boolean
    isIncome: boolean
    icon: string | null
    color: string | null
    nextDueDate: Date | null
    fromAccount: { id: string; name: string; icon: string | null } | null
    creditCard: { id: string; name: string; color: string | null } | null
    category: { id: string; name: string; icon: string | null; color: string | null } | null
  }
}

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  DAILY: "Diario",
  WEEKLY: "Semanal",
  BIWEEKLY: "Quincenal",
  MONTHLY: "Mensual",
  BIMONTHLY: "Bimestral",
  QUARTERLY: "Trimestral",
  YEARLY: "Anual",
}

export default function BillRow({ bill }: BillRowProps) {
  const router = useRouter()
  const [working, setWorking] = useState(false)

  async function handleDelete() {
    if (!confirm(`¿Eliminar "${bill.name}"? Se ocultara del listado pero el historial se conserva.`)) return
    setWorking(true)
    try {
      const result = await deleteBill(bill.id)
      if (result.success) router.refresh()
      else alert(result.error || "Error al eliminar")
    } finally {
      setWorking(false)
    }
  }

  async function handleToggle() {
    setWorking(true)
    try {
      const result = await toggleBillActive(bill.id)
      if (result.success) router.refresh()
      else alert(result.error || "Error al cambiar estado")
    } finally {
      setWorking(false)
    }
  }

  const accent = bill.color || (bill.isIncome ? "#10B981" : "#3B82F6")
  const next = bill.nextDueDate ? new Date(bill.nextDueDate) : null

  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden ${!bill.isActive ? "opacity-60" : ""}`}>
      <div className="h-1.5" style={{ backgroundColor: accent }} />
      <div className="p-4">
        <div className="flex justify-between items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl">{bill.icon || (bill.isIncome ? "💰" : "🧾")}</span>
              <h3 className="font-semibold text-gray-900 dark:text-white truncate">{bill.name}</h3>
              {bill.isIncome ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 rounded-full">
                  <ArrowUpIcon className="h-3 w-3" />
                  Ingreso
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 rounded-full">
                  <ArrowDownIcon className="h-3 w-3" />
                  Gasto
                </span>
              )}
              {bill.isAutoCharge && (
                <span className="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded-full">
                  Auto
                </span>
              )}
              {!bill.isActive && (
                <span className="px-2 py-0.5 text-xs font-medium bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 rounded-full">
                  Pausado
                </span>
              )}
            </div>

            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <div>
                <span className="font-semibold text-gray-900 dark:text-white">
                  ${bill.amount.toLocaleString("es-MX", { minimumFractionDigits: 2 })} {bill.currency}
                </span>{" "}
                · {FREQUENCY_LABELS[bill.frequency]}
                {bill.dayOfMonth ? ` · dia ${bill.dayOfMonth}` : ""}
              </div>
              {next ? (
                <div>
                  Proximo: <span className="font-medium text-gray-900 dark:text-white">{format(next, "d MMM yyyy", { locale: es })}</span>
                </div>
              ) : (
                <div className="text-amber-600 dark:text-amber-400">Sin proximas fechas</div>
              )}
              {(bill.fromAccount || bill.creditCard) && (
                <div className="text-xs">
                  {bill.fromAccount && <>Cuenta: {bill.fromAccount.name}</>}
                  {bill.creditCard && <>Tarjeta: {bill.creditCard.name}</>}
                </div>
              )}
              {bill.category && <div className="text-xs">Categoria: {bill.category.name}</div>}
            </div>
          </div>

          <div className="flex flex-col gap-1 ml-2">
            <button
              onClick={() => router.push(`/dashboard/finance/bills/${bill.id}`)}
              className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-md transition"
              title="Editar"
            >
              <PencilIcon className="h-5 w-5" />
            </button>
            <button
              onClick={handleToggle}
              disabled={working}
              className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition disabled:opacity-50"
              title={bill.isActive ? "Pausar" : "Reanudar"}
            >
              {bill.isActive ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
            </button>
            <button
              onClick={handleDelete}
              disabled={working}
              className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition disabled:opacity-50"
              title="Eliminar"
            >
              <TrashIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
