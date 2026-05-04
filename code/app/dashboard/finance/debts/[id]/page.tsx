import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "@heroicons/react/24/outline"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import InstallmentForm from "@/components/finance/debts/InstallmentForm"

export default async function EditInstallmentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireAuth()
  const { id } = await params

  const installment = await prisma.installmentDebt.findFirst({
    where: { id, userId: user.id, deletedAt: null },
  })
  if (!installment) notFound()

  return (
    <div className="p-4 sm:p-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <Link
            href="/dashboard/finance/debts"
            className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Volver a deudas
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-2">
            Editar deuda a plazos
          </h1>
        </div>

        <InstallmentForm installment={installment} />
      </div>
    </div>
  )
}
