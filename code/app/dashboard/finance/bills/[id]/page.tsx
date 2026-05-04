import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "@heroicons/react/24/outline"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import BillForm from "@/components/finance/bills/BillForm"

export default async function EditBillPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAuth()
  const { id } = await params

  const bill = await prisma.recurringBill.findFirst({
    where: { id, userId: user.id, deletedAt: null },
  })
  if (!bill) notFound()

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
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-2">Editar bill</h1>
        </div>

        <BillForm bill={bill} />
      </div>
    </div>
  )
}
