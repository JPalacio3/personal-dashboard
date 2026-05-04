"use client"

import { format } from "date-fns"
import { es } from "date-fns/locale"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CreditCardIcon,
  ReceiptPercentIcon,
  WalletIcon,
} from "@heroicons/react/24/outline"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type {
  BillOccurrence,
  CashflowDay,
  InstallmentOccurrence,
} from "@/lib/finance/cashflow"

interface DayDetailDrawerProps {
  open: boolean
  onClose: () => void
  date: Date | null
  startBalance: number
  dayData: CashflowDay | null
  bills: BillOccurrence[]
  installments?: InstallmentOccurrence[]
}

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
})

const KIND_LABEL: Record<string, string> = {
  SUBSCRIPTION: "Suscripción",
  UTILITY: "Servicio",
  RENT: "Renta",
  INSURANCE: "Seguro",
  LOAN: "Préstamo",
  MEMBERSHIP: "Membresía",
  OTHER: "Otro",
}

const INSTALLMENT_KIND_LABEL: Record<string, string> = {
  CC_MSI: "MSI",
  PERSONAL_LOAN: "Préstamo",
  BNPL: "BNPL",
}

export default function DayDetailDrawer({
  open,
  onClose,
  date,
  startBalance,
  dayData,
  bills,
  installments = [],
}: DayDetailDrawerProps) {
  if (!date) return null

  const expectedIn = dayData?.expectedIn ?? 0
  const expectedOut = dayData?.expectedOut ?? 0
  const net = expectedIn - expectedOut
  const projectedBalance = dayData?.projectedBalance ?? startBalance

  const incomeBills = bills.filter((b) => b.isIncome)
  const expenseBills = bills.filter((b) => !b.isIncome)
  const hasItems = bills.length + installments.length > 0

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="capitalize">
            {format(date, "EEEE d 'de' MMMM, yyyy", { locale: es })}
          </SheetTitle>
          <SheetDescription>
            Bills proyectados y balance estimado para este día.
          </SheetDescription>
        </SheetHeader>

        <div className="grid grid-cols-3 gap-2 mt-4">
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
            <p className="text-[10px] uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Ingresos
            </p>
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {fmtMXN.format(expectedIn)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-900/20">
            <p className="text-[10px] uppercase tracking-wide text-rose-700 dark:text-rose-400">
              Egresos
            </p>
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              {fmtMXN.format(expectedOut)}
            </p>
          </div>
          <div
            className={`p-3 rounded-lg ${
              projectedBalance < 0
                ? "bg-amber-50 dark:bg-amber-900/20"
                : "bg-gray-50 dark:bg-gray-800/60"
            }`}
          >
            <p
              className={`text-[10px] uppercase tracking-wide ${
                projectedBalance < 0
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              Proyectado
            </p>
            <p
              className={`text-sm font-semibold ${
                projectedBalance < 0
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-gray-900 dark:text-white"
              }`}
            >
              {fmtMXN.format(projectedBalance)}
            </p>
          </div>
        </div>

        <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          Neto del día:{" "}
          <span
            className={
              net >= 0
                ? "text-emerald-600 dark:text-emerald-400 font-medium"
                : "text-rose-600 dark:text-rose-400 font-medium"
            }
          >
            {net >= 0 ? "+" : ""}
            {fmtMXN.format(net)}
          </span>
        </div>

        {!hasItems ? (
          <div className="mt-6 text-center py-8 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Sin bills ni mensualidades proyectados este día.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {incomeBills.length > 0 && (
              <BillSection title="Ingresos" bills={incomeBills} accent="income" />
            )}
            {expenseBills.length > 0 && (
              <BillSection title="Egresos" bills={expenseBills} accent="expense" />
            )}
            {installments.length > 0 && (
              <InstallmentSection installments={installments} />
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

function InstallmentSection({ installments }: { installments: InstallmentOccurrence[] }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <ReceiptPercentIcon className="h-4 w-4 text-violet-600 dark:text-violet-400" />
        <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Mensualidades
        </h4>
      </div>
      <div className="space-y-2">
        {installments.map((inst) => (
          <div
            key={`${inst.installmentId}-${inst.date}`}
            className="p-3 rounded-lg border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                  {inst.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {INSTALLMENT_KIND_LABEL[inst.kind] ?? inst.kind} ·{" "}
                  {inst.installmentNumber}/{inst.totalInstallments}
                </p>
                {(inst.fromAccountName || inst.creditCardName) && (
                  <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    {inst.fromAccountName ? (
                      <>
                        <WalletIcon className="h-3 w-3" /> {inst.fromAccountName}
                      </>
                    ) : (
                      <>
                        <CreditCardIcon className="h-3 w-3" /> {inst.creditCardName}
                      </>
                    )}
                  </div>
                )}
              </div>
              <p className="text-sm font-semibold text-violet-600 dark:text-violet-400 shrink-0">
                −{fmtMXN.format(inst.amount)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function BillSection({
  title,
  bills,
  accent,
}: {
  title: string
  bills: BillOccurrence[]
  accent: "income" | "expense"
}) {
  const Icon = accent === "income" ? ArrowUpIcon : ArrowDownIcon
  const colorClass =
    accent === "income"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400"

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`h-4 w-4 ${colorClass}`} />
        <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {title}
        </h4>
      </div>
      <div className="space-y-2">
        {bills.map((bill) => (
          <div
            key={`${bill.billId}-${bill.date}`}
            className="p-3 rounded-lg border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                  {bill.icon ? <span className="mr-1">{bill.icon}</span> : null}
                  {bill.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {KIND_LABEL[bill.kind] ?? bill.kind}
                  {bill.categoryName ? ` · ${bill.categoryName}` : ""}
                </p>
                {(bill.fromAccountName || bill.creditCardName) && (
                  <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    {bill.fromAccountName ? (
                      <>
                        <WalletIcon className="h-3 w-3" /> {bill.fromAccountName}
                      </>
                    ) : (
                      <>
                        <CreditCardIcon className="h-3 w-3" /> {bill.creditCardName}
                      </>
                    )}
                  </div>
                )}
              </div>
              <p className={`text-sm font-semibold ${colorClass} shrink-0`}>
                {accent === "income" ? "+" : "−"}
                {fmtMXN.format(bill.amount)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
