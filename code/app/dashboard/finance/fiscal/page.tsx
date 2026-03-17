import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import FiscalProfileSetup from "@/components/finance/fiscal/FiscalProfileSetup"
import FiscalDashboardClient from "@/components/finance/fiscal/FiscalDashboardClient"

export default async function FiscalPage() {
  const user = await requireAuth()

  const [accountCount, cardCount, walletCount, profile] = await Promise.all([
    prisma.financialAccount.count({ where: { userId: user.id, isActive: true } }),
    prisma.creditCard.count({ where: { userId: user.id, isActive: true } }),
    prisma.onchainWallet.count({ where: { userId: user.id } }),
    prisma.fiscalProfile.findUnique({ where: { userId: user.id } }),
  ])

  // If no profile, show setup
  if (!profile) {
    return (
      <div className="p-4 sm:p-8">
        <FinanceModeTabs accountCount={accountCount} cardCount={cardCount} walletCount={walletCount} />
        <FiscalProfileSetup />
      </div>
    )
  }

  const fiscalYear = profile.fiscalYear
  const startOfYear = new Date(fiscalYear, 0, 1)
  const endOfYear = new Date(fiscalYear + 1, 0, 1)

  const [incomes, deductions, calculations, deductionCategories, availableTransactions] = await Promise.all([
    prisma.fiscalIncome.findMany({
      where: { userId: user.id, period: { gte: startOfYear, lt: endOfYear } },
      orderBy: { period: "asc" },
    }),
    prisma.fiscalDeduction.findMany({
      where: { userId: user.id, period: { gte: startOfYear, lt: endOfYear } },
      include: { category: { select: { id: true, name: true, slug: true, icon: true, metadata: true } } },
      orderBy: { period: "asc" },
    }),
    prisma.fiscalIsrCalculation.findMany({
      where: { userId: user.id, period: { gte: startOfYear, lt: endOfYear } },
      orderBy: { period: "asc" },
    }),
    prisma.catalogItem.findMany({
      where: { catalogType: "fiscal_deduction_category", isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, slug: true, icon: true, metadata: true },
    }),
    // Transactions that are income-type and NOT yet linked to fiscal
    prisma.transaction.findMany({
      where: {
        userId: user.id,
        date: { gte: startOfYear, lt: endOfYear },
        typeItem: { slug: { contains: "ingreso" } },
        fiscalIncome: null,
      },
      select: { id: true, description: true, amount: true, date: true },
      orderBy: { date: "desc" },
      take: 100,
    }),
  ])

  // Serialize dates for client
  const serializedIncomes = incomes.map((i) => ({
    ...i,
    period: i.period.toISOString(),
    date: i.date.toISOString(),
    createdAt: undefined,
    updatedAt: undefined,
  }))

  const serializedDeductions = deductions.map((d) => ({
    id: d.id,
    categoryId: d.categoryId,
    categoryName: d.category.name,
    categorySlug: d.category.slug,
    categoryIcon: d.category.icon,
    categoryMeta: d.category.metadata as { regimes?: string[]; capType?: string; capValue?: number } | null,
    regime: d.regime,
    description: d.description,
    amount: d.amount,
    receiptNumber: d.receiptNumber,
    payeeName: d.payeeName,
    payeeRfc: d.payeeRfc,
    period: d.period.toISOString(),
  }))

  const serializedCalculations = calculations.map((c) => ({
    period: c.period.toISOString(),
    isAnnual: c.isAnnual,
    totalIncome: c.totalIncome,
    totalDeductions: c.totalDeductions,
    taxableBase: c.taxableBase,
    lowerLimit: c.lowerLimit,
    surplus: c.surplus,
    surplusRate: c.surplusRate,
    surplusTax: c.surplusTax,
    fixedFee: c.fixedFee,
    grossIsr: c.grossIsr,
    totalWithheld: c.totalWithheld,
    previousPayments: c.previousPayments,
    isrPayable: c.isrPayable,
    isrInFavor: c.isrInFavor,
  }))

  const serializedTransactions = availableTransactions.map((t) => ({
    id: t.id,
    description: t.description,
    amount: t.amount,
    date: t.date.toISOString(),
  }))

  const serializedCategories = deductionCategories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    metadata: c.metadata as { regimes?: string[]; capType?: string; capValue?: number } | null,
  }))

  return (
    <div className="p-4 sm:p-8">
      <FinanceModeTabs accountCount={accountCount} cardCount={cardCount} walletCount={walletCount} />
      <FiscalDashboardClient
        profile={{
          regimes: profile.regimes,
          fiscalYear: profile.fiscalYear,
          rfc: profile.rfc,
          arrendamientoMode: profile.arrendamientoMode,
        }}
        incomes={serializedIncomes}
        deductions={serializedDeductions}
        calculations={serializedCalculations}
        deductionCategories={serializedCategories}
        availableTransactions={serializedTransactions}
      />
    </div>
  )
}
