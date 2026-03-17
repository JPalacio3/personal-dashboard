"use client"

import { useState, useMemo } from "react"
import type { TaxRegime, FiscalIncomeSource } from "@prisma/client"
import { recalculateIsr } from "@/app/dashboard/finance/fiscal/actions"
import FiscalProfileCard from "./FiscalProfileCard"
import FiscalProfileSetup from "./FiscalProfileSetup"
import FiscalSummaryCards from "./FiscalSummaryCards"
import DeductionCapProgress from "./DeductionCapProgress"
import FiscalIncomeForm from "./FiscalIncomeForm"
import FiscalIncomeTable from "./FiscalIncomeTable"
import FiscalDeductionForm from "./FiscalDeductionForm"
import FiscalDeductionTable from "./FiscalDeductionTable"
import IsrCalculationCard from "./IsrCalculationCard"
import IsrMonthlyBreakdown from "./IsrMonthlyBreakdown"
import FiscalYearSelector from "./FiscalYearSelector"
import TransactionLinker from "./TransactionLinker"
import {
  getDeductionUsageByCategory,
  getGlobalDeductionUsage,
  type DeductionEntry,
} from "@/lib/finance/fiscal/isr-engine"

// Types for serialized data from server
interface SerializedProfile {
  regimes: TaxRegime[]
  fiscalYear: number
  rfc: string | null
  arrendamientoMode: string | null
}

interface SerializedIncome {
  id: string
  regime: TaxRegime
  source: FiscalIncomeSource
  description: string
  grossAmount: number
  isrWithheld: number
  netAmount: number
  payerName: string | null
  payerRfc: string | null
  period: string // ISO string
}

interface SerializedDeduction {
  id: string
  categoryId: string
  categoryName: string
  categorySlug: string
  categoryIcon: string | null
  categoryMeta: { regimes?: string[]; capType?: string; capValue?: number } | null
  regime: string | null
  description: string
  amount: number
  receiptNumber: string | null
  payeeName: string | null
  payeeRfc: string | null
  period: string
}

interface SerializedCalculation {
  period: string
  isAnnual: boolean
  totalIncome: number
  totalDeductions: number
  taxableBase: number
  lowerLimit: number
  surplus: number
  surplusRate: number
  surplusTax: number
  fixedFee: number
  grossIsr: number
  totalWithheld: number
  previousPayments: number
  isrPayable: number
  isrInFavor: number
}

interface DeductionCategoryOption {
  id: string
  name: string
  slug: string
  icon: string | null
  metadata: { regimes?: string[]; capType?: string; capValue?: number } | null
}

interface AvailableTransaction {
  id: string
  description: string | null
  amount: number
  date: string
}

interface FiscalDashboardClientProps {
  profile: SerializedProfile
  incomes: SerializedIncome[]
  deductions: SerializedDeduction[]
  calculations: SerializedCalculation[]
  deductionCategories: DeductionCategoryOption[]
  availableTransactions: AvailableTransaction[]
}

function downloadCSV(filename: string, csvContent: string) {
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export default function FiscalDashboardClient({
  profile,
  incomes,
  deductions,
  calculations,
  deductionCategories,
  availableTransactions,
}: FiscalDashboardClientProps) {
  const [showEditProfile, setShowEditProfile] = useState(false)
  const [showIncomeForm, setShowIncomeForm] = useState(false)
  const [showDeductionForm, setShowDeductionForm] = useState(false)
  const [showTransactionLinker, setShowTransactionLinker] = useState(false)
  const [editingIncome, setEditingIncome] = useState<SerializedIncome | null>(null)
  const [editingDeduction, setEditingDeduction] = useState<SerializedDeduction | null>(null)
  const [calculating, setCalculating] = useState(false)
  const [fiscalYear, setFiscalYear] = useState(profile.fiscalYear)

  // Summary computations
  const totalIncome = incomes.reduce((s, i) => s + i.grossAmount, 0)
  const totalWithheld = incomes.reduce((s, i) => s + i.isrWithheld, 0)

  const incomeByRegime = useMemo(() => {
    const map = new Map<TaxRegime, number>()
    for (const i of incomes) {
      map.set(i.regime, (map.get(i.regime) || 0) + i.grossAmount)
    }
    return Array.from(map.entries()).map(([regime, total]) => ({ regime, total }))
  }, [incomes])

  const annualCalc = calculations.find((c) => c.isAnnual)
  const estimatedIsr = annualCalc?.grossIsr || 0
  const balance = annualCalc ? annualCalc.isrPayable - annualCalc.isrInFavor : 0

  // Deduction progress
  const deductionEntries: DeductionEntry[] = deductions.map((d) => ({
    categorySlug: d.categorySlug,
    regime: d.regime,
    amount: d.amount,
    period: d.period,
  }))

  const personalDeductions = deductionEntries.filter((d) => !d.regime)

  const categoryMetas = deductionCategories
    .filter((c) => {
      const meta = c.metadata as { regimes?: string[] } | null
      return !meta?.regimes || meta.regimes.length === 0
    })
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      capType: (c.metadata as { capType?: string } | null)?.capType,
      capValue: (c.metadata as { capValue?: number } | null)?.capValue,
    }))

  const categoryProgress = getDeductionUsageByCategory(deductionEntries, totalIncome, categoryMetas)
  const globalUsage = getGlobalDeductionUsage(personalDeductions, totalIncome)

  const handleRecalculate = async () => {
    setCalculating(true)
    await recalculateIsr(fiscalYear)
    setCalculating(false)
  }

  const handleExportCSV = () => {
    const lines: string[] = []

    // Ingresos
    lines.push("=== CEDULA DE INGRESOS ===")
    lines.push("Periodo,Régimen,Descripción,Monto Bruto,ISR Retenido,Neto,Pagador")
    for (const i of incomes) {
      lines.push([
        new Date(i.period).toISOString().slice(0, 7),
        i.regime,
        `"${i.description}"`,
        i.grossAmount.toFixed(2),
        i.isrWithheld.toFixed(2),
        i.netAmount.toFixed(2),
        `"${i.payerName || ""}"`,
      ].join(","))
    }

    lines.push("")
    lines.push("=== DEDUCCIONES ===")
    lines.push("Periodo,Categoría,Descripción,Monto,Factura,Proveedor")
    for (const d of deductions) {
      lines.push([
        new Date(d.period).toISOString().slice(0, 7),
        `"${d.categoryName}"`,
        `"${d.description}"`,
        d.amount.toFixed(2),
        `"${d.receiptNumber || ""}"`,
        `"${d.payeeName || ""}"`,
      ].join(","))
    }

    if (annualCalc) {
      lines.push("")
      lines.push("=== CALCULO ISR ANUAL ===")
      lines.push("Concepto,Monto")
      lines.push(`Ingresos Acumulados,${annualCalc.totalIncome.toFixed(2)}`)
      lines.push(`Deducciones,${annualCalc.totalDeductions.toFixed(2)}`)
      lines.push(`Base Gravable,${annualCalc.taxableBase.toFixed(2)}`)
      lines.push(`ISR Causado,${annualCalc.grossIsr.toFixed(2)}`)
      lines.push(`ISR Retenido,${annualCalc.totalWithheld.toFixed(2)}`)
      lines.push(`ISR a Pagar,${annualCalc.isrPayable.toFixed(2)}`)
      lines.push(`ISR a Favor,${annualCalc.isrInFavor.toFixed(2)}`)
    }

    downloadCSV(`cedula-fiscal-${fiscalYear}.csv`, lines.join("\n"))
  }

  // If editing profile
  if (showEditProfile) {
    return <FiscalProfileSetup existingProfile={profile} />
  }

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <FiscalYearSelector currentYear={fiscalYear} onChange={setFiscalYear} />
        <div className="flex gap-2 ml-auto">
          <button
            onClick={handleRecalculate}
            disabled={calculating}
            className="px-4 py-1.5 text-sm font-medium bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition-colors disabled:opacity-50"
          >
            {calculating ? "Calculando..." : "Recalcular ISR"}
          </button>
          <button
            onClick={handleExportCSV}
            disabled={incomes.length === 0}
            className="px-4 py-1.5 text-sm font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors disabled:opacity-50"
          >
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Profile card */}
      <FiscalProfileCard profile={profile} onEdit={() => setShowEditProfile(true)} />

      {/* Summary */}
      <FiscalSummaryCards
        totalIncome={totalIncome}
        incomeByRegime={incomeByRegime}
        totalWithheld={totalWithheld}
        estimatedIsr={estimatedIsr}
        balance={balance}
      />

      {/* ISR Calculation + Deduction Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <IsrCalculationCard calculation={annualCalc || null} year={fiscalYear} />
        </div>
        <DeductionCapProgress
          categories={categoryProgress}
          globalUsed={globalUsage.used}
          globalCap={globalUsage.cap}
          globalPercentage={globalUsage.percentage}
        />
      </div>

      {/* Monthly breakdown */}
      <IsrMonthlyBreakdown
        calculations={calculations.map((c) => ({ ...c, period: new Date(c.period) }))}
        year={fiscalYear}
      />

      {/* Incomes section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Ingresos</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setShowTransactionLinker(true)}
              className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-blue-300 dark:border-blue-600 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
            >
              Vincular Transacción
            </button>
            <button
              onClick={() => { setEditingIncome(null); setShowIncomeForm(true) }}
              className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              + Agregar Ingreso
            </button>
          </div>
        </div>

        {showTransactionLinker && (
          <div className="mb-4">
            <TransactionLinker
              transactions={availableTransactions.map((t) => ({ ...t, date: new Date(t.date) }))}
              activeRegimes={profile.regimes}
              onClose={() => setShowTransactionLinker(false)}
            />
          </div>
        )}

        {showIncomeForm && (
          <div className="mb-4">
            <FiscalIncomeForm
              activeRegimes={profile.regimes}
              editingIncome={editingIncome ? {
                ...editingIncome,
                period: new Date(editingIncome.period),
              } : null}
              onClose={() => { setShowIncomeForm(false); setEditingIncome(null) }}
            />
          </div>
        )}

        <FiscalIncomeTable
          incomes={incomes.map((i) => ({ ...i, period: new Date(i.period) }))}
          activeRegimes={profile.regimes}
          onEdit={(income) => {
            setEditingIncome({
              ...income,
              period: income.period.toISOString(),
              payerRfc: null,
            } as SerializedIncome)
            setShowIncomeForm(true)
          }}
        />
      </div>

      {/* Deductions section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Deducciones</h2>
          <button
            onClick={() => { setEditingDeduction(null); setShowDeductionForm(true) }}
            className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            + Agregar Deducción
          </button>
        </div>

        {showDeductionForm && (
          <div className="mb-4">
            <FiscalDeductionForm
              categories={deductionCategories}
              activeRegimes={profile.regimes}
              editingDeduction={editingDeduction ? {
                ...editingDeduction,
                period: new Date(editingDeduction.period),
              } : null}
              onClose={() => { setShowDeductionForm(false); setEditingDeduction(null) }}
            />
          </div>
        )}

        <FiscalDeductionTable
          deductions={deductions.map((d) => ({
            id: d.id,
            categoryId: d.categoryId,
            categoryName: d.categoryName,
            categoryIcon: d.categoryIcon,
            regime: d.regime,
            description: d.description,
            amount: d.amount,
            receiptNumber: d.receiptNumber,
            payeeName: d.payeeName,
            payeeRfc: d.payeeRfc,
            period: new Date(d.period),
          }))}
          onEdit={(deduction) => {
            const original = deductions.find((d) => d.id === deduction.id)
            if (original) {
              setEditingDeduction(original)
              setShowDeductionForm(true)
            }
          }}
        />
      </div>

      {/* Mobile FAB */}
      <div className="fixed bottom-20 right-6 sm:hidden z-50 flex flex-col gap-2">
        <button
          onClick={() => { setEditingDeduction(null); setShowDeductionForm(true) }}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 active:scale-95 transition-all"
          title="Nueva Deducción"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
        </button>
        <button
          onClick={() => { setEditingIncome(null); setShowIncomeForm(true) }}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-700 active:scale-95 transition-all"
          title="Nuevo Ingreso"
        >
          <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
        </button>
      </div>
    </div>
  )
}
