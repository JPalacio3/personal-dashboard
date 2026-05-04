import Link from "next/link"
import { PlusIcon } from "@heroicons/react/24/outline"
import BillRow from "./BillRow"
import type { BillKind, RecurrenceFrequency } from "@prisma/client"

interface BillListProps {
  bills: Array<{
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
  }>
}

export default function BillList({ bills }: BillListProps) {
  if (bills.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-12 text-center">
        <p className="text-gray-500 dark:text-gray-400 text-lg font-medium">Sin bills recurrentes</p>
        <p className="text-gray-400 dark:text-gray-500 mt-2">
          Registra suscripciones, renta, servicios y otros pagos fijos para verlos juntos.
        </p>
        <Link
          href="/dashboard/finance/bills/new"
          className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
        >
          <PlusIcon className="h-5 w-5" />
          Nuevo bill
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {bills.map((bill) => (
        <BillRow key={bill.id} bill={bill} />
      ))}
    </div>
  )
}
