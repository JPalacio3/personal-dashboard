"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import {
  PlusIcon,
  PencilIcon,
  TrashIcon,
  PauseIcon,
  PlayIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline"
import type { InstallmentKind } from "@prisma/client"
import {
  deleteInstallment,
  markInstallmentPaid,
  toggleInstallmentActive,
} from "@/app/dashboard/finance/debts/actions"
import InstallmentProgressBar from "./InstallmentProgressBar"

interface InstallmentListProps {
  installments: Array<{
    id: string
    name: string
    kind: InstallmentKind
    principal: number
    currency: string
    installmentAmount: number
    totalInstallments: number
    paidInstallments: number
    paymentDay: number
    interestRate: number
    isActive: boolean
    notes: string | null
    nextPaymentDate: Date | null
    remainingBalance: number
    fromAccount: { id: string; name: string; icon: string | null } | null
    creditCard: { id: string; name: string; color: string | null } | null
  }>
}

const KIND_LABEL: Record<InstallmentKind, string> = {
  CC_MSI: "MSI tarjeta",
  PERSONAL_LOAN: "Préstamo",
  BNPL: "BNPL",
}

const KIND_ICON: Record<InstallmentKind, string> = {
  CC_MSI: "💳",
  PERSONAL_LOAN: "🏦",
  BNPL: "🛒",
}

export default function InstallmentList({ installments }: InstallmentListProps) {
  if (installments.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-12 text-center">
        <p className="text-gray-500 dark:text-gray-400 text-lg font-medium">
          Sin deudas a plazos
        </p>
        <p className="text-gray-400 dark:text-gray-500 mt-2">
          Registra MSI, BNPL o préstamos personales para verlos integrados al calendar y al
          safe-to-spend.
        </p>
        <Link
          href="/dashboard/finance/debts/new"
          className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition font-medium"
        >
          <PlusIcon className="h-5 w-5" />
          Nueva deuda
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {installments.map((inst) => (
        <InstallmentRow key={inst.id} installment={inst} />
      ))}
    </div>
  )
}

function InstallmentRow({ installment }: { installment: InstallmentListProps["installments"][number] }) {
  const router = useRouter()
  const [working, setWorking] = useState(false)

  const isPaid = installment.paidInstallments >= installment.totalInstallments
  const next = installment.nextPaymentDate ? new Date(installment.nextPaymentDate) : null

  async function handleDelete() {
    if (
      !confirm(
        `¿Eliminar "${installment.name}"? Se ocultará del listado pero el historial se conserva.`,
      )
    )
      return
    setWorking(true)
    try {
      const result = await deleteInstallment(installment.id)
      if (result.success) router.refresh()
      else alert(result.error || "Error al eliminar")
    } finally {
      setWorking(false)
    }
  }

  async function handleToggle() {
    setWorking(true)
    try {
      const result = await toggleInstallmentActive(installment.id)
      if (result.success) router.refresh()
      else alert(result.error || "Error al cambiar estado")
    } finally {
      setWorking(false)
    }
  }

  async function handleMarkPaid() {
    if (
      !confirm(
        `¿Marcar como pagada la mensualidad ${
          installment.paidInstallments + 1
        }/${installment.totalInstallments} de "${installment.name}"?`,
      )
    )
      return
    setWorking(true)
    try {
      const result = await markInstallmentPaid(installment.id)
      if (result.success) router.refresh()
      else alert(result.error || "Error al marcar pago")
    } finally {
      setWorking(false)
    }
  }

  const accent = isPaid ? "#16A34A" : installment.isActive ? "#7C3AED" : "#9CA3AF"

  return (
    <div
      className={`bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden ${
        !installment.isActive ? "opacity-60" : ""
      }`}
    >
      <div className="h-1.5" style={{ backgroundColor: accent }} />
      <div className="p-4">
        <div className="flex justify-between items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl">{KIND_ICON[installment.kind]}</span>
              <h3 className="font-semibold text-gray-900 dark:text-white truncate">
                {installment.name}
              </h3>
              <span className="px-2 py-0.5 text-xs font-medium bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300 rounded-full">
                {KIND_LABEL[installment.kind]}
              </span>
              {isPaid && (
                <span className="px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 rounded-full">
                  Liquidada
                </span>
              )}
              {!installment.isActive && !isPaid && (
                <span className="px-2 py-0.5 text-xs font-medium bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 rounded-full">
                  Pausada
                </span>
              )}
            </div>

            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <div>
                <span className="font-semibold text-gray-900 dark:text-white">
                  $
                  {installment.installmentAmount.toLocaleString("es-MX", {
                    minimumFractionDigits: 2,
                  })}{" "}
                  {installment.currency}
                </span>{" "}
                / mes · día {installment.paymentDay}
              </div>
              {next && !isPaid ? (
                <div>
                  Próximo pago:{" "}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {format(next, "d MMM yyyy", { locale: es })}
                  </span>
                </div>
              ) : isPaid ? (
                <div className="text-emerald-600 dark:text-emerald-400">
                  Mensualidades completadas
                </div>
              ) : (
                <div className="text-amber-600 dark:text-amber-400">Sin próximas fechas</div>
              )}
              <div className="text-xs">
                Saldo pendiente:{" "}
                <span className="font-medium text-gray-900 dark:text-white">
                  $
                  {installment.remainingBalance.toLocaleString("es-MX", {
                    minimumFractionDigits: 2,
                  })}{" "}
                  {installment.currency}
                </span>{" "}
                · principal $
                {installment.principal.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                {installment.interestRate > 0 ? ` · ${installment.interestRate}% anual` : ""}
              </div>
              {(installment.fromAccount || installment.creditCard) && (
                <div className="text-xs">
                  {installment.fromAccount && <>Cuenta: {installment.fromAccount.name}</>}
                  {installment.creditCard && <>Tarjeta: {installment.creditCard.name}</>}
                </div>
              )}
            </div>

            <InstallmentProgressBar
              paid={installment.paidInstallments}
              total={installment.totalInstallments}
              className="mt-3"
            />
          </div>

          <div className="flex flex-col gap-1 ml-2">
            {!isPaid && (
              <button
                onClick={handleMarkPaid}
                disabled={working}
                className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-md transition disabled:opacity-50"
                title="Marcar pago"
              >
                <CheckCircleIcon className="h-5 w-5" />
              </button>
            )}
            <button
              onClick={() => router.push(`/dashboard/finance/debts/${installment.id}`)}
              className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-md transition"
              title="Editar"
            >
              <PencilIcon className="h-5 w-5" />
            </button>
            {!isPaid && (
              <button
                onClick={handleToggle}
                disabled={working}
                className="p-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition disabled:opacity-50"
                title={installment.isActive ? "Pausar" : "Reanudar"}
              >
                {installment.isActive ? (
                  <PauseIcon className="h-5 w-5" />
                ) : (
                  <PlayIcon className="h-5 w-5" />
                )}
              </button>
            )}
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
