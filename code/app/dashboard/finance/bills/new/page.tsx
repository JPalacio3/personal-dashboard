import { requireAuth } from "@/lib/auth/utils"
import Link from "next/link"
import { ArrowLeftIcon } from "@heroicons/react/24/outline"
import BillForm from "@/components/finance/bills/BillForm"

export default async function NewBillPage() {
  await requireAuth()

  return (
    <div className="p-4 sm:p-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <Link
            href="/dashboard/finance/bills"
            className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Volver a bills
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-2">Nuevo bill</h1>
        </div>

        <BillForm />
      </div>
    </div>
  )
}
