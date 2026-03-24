"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { createAuditLog } from "@/lib/audit/logger"
import {
  FiscalProfileSchema,
  FiscalIncomeSchema,
  FiscalDeductionSchema,
} from "@/lib/validations/fiscal"
import {
  calculateMonthlyProvisionalIsr,
  calculateAnnualIsr,
  calculateBlindDeduction,
  type IncomeEntry,
  type DeductionEntry,
} from "@/lib/finance/fiscal/isr-engine"

const FISCAL_PATH = "/dashboard/finance/fiscal"

// ============================================
// FISCAL PROFILE
// ============================================

export async function upsertFiscalProfile(formData: FormData) {
  try {
    const user = await requireAuth()

    const regimesRaw = formData.getAll("regimes") as string[]
    const rawData = {
      regimes: regimesRaw,
      fiscalYear: formData.get("fiscalYear"),
      rfc: (formData.get("rfc") as string)?.trim().toUpperCase() || "",
      arrendamientoMode: formData.get("arrendamientoMode") || undefined,
    }

    const validated = FiscalProfileSchema.parse(rawData)

    const profile = await prisma.fiscalProfile.upsert({
      where: { userId: user.id },
      update: {
        regimes: validated.regimes,
        fiscalYear: validated.fiscalYear,
        rfc: validated.rfc || null,
        arrendamientoMode: validated.arrendamientoMode || null,
      },
      create: {
        userId: user.id,
        regimes: validated.regimes,
        fiscalYear: validated.fiscalYear,
        rfc: validated.rfc || null,
        arrendamientoMode: validated.arrendamientoMode || null,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_PROFILE_UPSERTED",
      metadata: { entity: "fiscal_profile", profileId: profile.id, regimes: validated.regimes },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, profile }
  } catch (error: unknown) {
    console.error("Error upsertFiscalProfile:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al guardar perfil fiscal" }
  }
}

// ============================================
// FISCAL INCOME
// ============================================

export async function createFiscalIncome(formData: FormData) {
  try {
    const user = await requireAuth()

    // Transform period "YYYY-MM" → "YYYY-MM-15" to avoid timezone offset
    const periodRaw = formData.get("period") as string
    const periodValue = periodRaw && !periodRaw.includes("-", 5) ? periodRaw + "-15" : periodRaw

    // Transform date to avoid timezone offset
    const dateRaw = formData.get("date") as string | null
    const dateValue = dateRaw ? dateRaw + "T12:00:00" : undefined

    const rawData = {
      regime: formData.get("regime") as string,
      source: formData.get("source") || "MANUAL",
      transactionId: (formData.get("transactionId") as string)?.trim() || "",
      description: (formData.get("description") as string)?.trim(),
      grossAmount: formData.get("grossAmount"),
      isrWithheld: formData.get("isrWithheld") || 0,
      payerName: (formData.get("payerName") as string)?.trim() || "",
      payerRfc: (formData.get("payerRfc") as string)?.trim().toUpperCase() || "",
      period: periodValue,
      date: dateValue,
    }

    const validated = FiscalIncomeSchema.parse(rawData)

    // Validate transaction belongs to user if linked
    if (validated.transactionId) {
      const tx = await prisma.transaction.findFirst({
        where: { id: validated.transactionId, userId: user.id },
      })
      if (!tx) return { success: false, error: "Transacción no encontrada" }
    }

    const netAmount = validated.grossAmount - validated.isrWithheld

    const income = await prisma.fiscalIncome.create({
      data: {
        userId: user.id,
        regime: validated.regime,
        source: validated.source,
        transactionId: validated.transactionId || null,
        description: validated.description,
        grossAmount: validated.grossAmount,
        isrWithheld: validated.isrWithheld,
        netAmount,
        payerName: validated.payerName || null,
        payerRfc: validated.payerRfc || null,
        period: validated.period,
        date: validated.date || new Date(),
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_INCOME_CREATED",
      metadata: { entity: "fiscal_income", incomeId: income.id, regime: validated.regime, amount: validated.grossAmount },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, income }
  } catch (error: unknown) {
    console.error("Error createFiscalIncome:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al crear ingreso" }
  }
}

export async function updateFiscalIncome(id: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const existing = await prisma.fiscalIncome.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return { success: false, error: "Ingreso no encontrado" }

    // Transform period "YYYY-MM" → "YYYY-MM-15" to avoid timezone offset
    const periodRaw = formData.get("period") as string
    const periodValue = periodRaw && !periodRaw.includes("-", 5) ? periodRaw + "-15" : periodRaw

    // Transform date to avoid timezone offset
    const dateRaw = formData.get("date") as string | null
    const dateValue = dateRaw ? dateRaw + "T12:00:00" : undefined

    const rawData = {
      regime: formData.get("regime") as string,
      source: formData.get("source") || "MANUAL",
      transactionId: (formData.get("transactionId") as string)?.trim() || "",
      description: (formData.get("description") as string)?.trim(),
      grossAmount: formData.get("grossAmount"),
      isrWithheld: formData.get("isrWithheld") || 0,
      payerName: (formData.get("payerName") as string)?.trim() || "",
      payerRfc: (formData.get("payerRfc") as string)?.trim().toUpperCase() || "",
      period: periodValue,
      date: dateValue,
    }

    const validated = FiscalIncomeSchema.parse(rawData)
    const netAmount = validated.grossAmount - validated.isrWithheld

    const income = await prisma.fiscalIncome.update({
      where: { id },
      data: {
        regime: validated.regime,
        source: validated.source,
        transactionId: validated.transactionId || null,
        description: validated.description,
        grossAmount: validated.grossAmount,
        isrWithheld: validated.isrWithheld,
        netAmount,
        payerName: validated.payerName || null,
        payerRfc: validated.payerRfc || null,
        period: validated.period,
        date: validated.date || existing.date,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_INCOME_UPDATED",
      metadata: { entity: "fiscal_income", incomeId: id },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, income }
  } catch (error: unknown) {
    console.error("Error updateFiscalIncome:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al actualizar ingreso" }
  }
}

export async function deleteFiscalIncome(id: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.fiscalIncome.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return { success: false, error: "Ingreso no encontrado" }

    await prisma.fiscalIncome.delete({ where: { id } })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_INCOME_DELETED",
      metadata: { entity: "fiscal_income", incomeId: id },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true }
  } catch (error: unknown) {
    console.error("Error deleteFiscalIncome:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al eliminar ingreso" }
  }
}

// ============================================
// FISCAL DEDUCTION
// ============================================

export async function createFiscalDeduction(formData: FormData) {
  try {
    const user = await requireAuth()

    // Transform period "YYYY-MM" → "YYYY-MM-15" to avoid timezone offset
    const dedPeriodRaw = formData.get("period") as string
    const dedPeriodValue = dedPeriodRaw && !dedPeriodRaw.includes("-", 5) ? dedPeriodRaw + "-15" : dedPeriodRaw

    const dedDateRaw = formData.get("date") as string | null
    const dedDateValue = dedDateRaw ? dedDateRaw + "T12:00:00" : undefined

    const rawData = {
      categoryId: formData.get("categoryId") as string,
      regime: (formData.get("regime") as string) || null,
      description: (formData.get("description") as string)?.trim(),
      amount: formData.get("amount"),
      receiptNumber: (formData.get("receiptNumber") as string)?.trim() || "",
      payeeName: (formData.get("payeeName") as string)?.trim() || "",
      payeeRfc: (formData.get("payeeRfc") as string)?.trim().toUpperCase() || "",
      period: dedPeriodValue,
      date: dedDateValue,
    }

    const validated = FiscalDeductionSchema.parse(rawData)

    // Validate category exists
    const category = await prisma.catalogItem.findFirst({
      where: { id: validated.categoryId, catalogType: "fiscal_deduction_category", isActive: true },
    })
    if (!category) return { success: false, error: "Categoría no encontrada" }

    const deduction = await prisma.fiscalDeduction.create({
      data: {
        userId: user.id,
        categoryId: validated.categoryId,
        regime: validated.regime || null,
        description: validated.description,
        amount: validated.amount,
        receiptNumber: validated.receiptNumber || null,
        payeeName: validated.payeeName || null,
        payeeRfc: validated.payeeRfc || null,
        period: validated.period,
        date: validated.date || new Date(),
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_DEDUCTION_CREATED",
      metadata: { entity: "fiscal_deduction", deductionId: deduction.id, categoryId: validated.categoryId },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, deduction }
  } catch (error: unknown) {
    console.error("Error createFiscalDeduction:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al crear deducción" }
  }
}

export async function updateFiscalDeduction(id: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const existing = await prisma.fiscalDeduction.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return { success: false, error: "Deducción no encontrada" }

    // Transform period "YYYY-MM" → "YYYY-MM-15" to avoid timezone offset
    const updDedPeriodRaw = formData.get("period") as string
    const updDedPeriodValue = updDedPeriodRaw && !updDedPeriodRaw.includes("-", 5) ? updDedPeriodRaw + "-15" : updDedPeriodRaw

    const updDedDateRaw = formData.get("date") as string | null
    const updDedDateValue = updDedDateRaw ? updDedDateRaw + "T12:00:00" : undefined

    const rawData = {
      categoryId: formData.get("categoryId") as string,
      regime: (formData.get("regime") as string) || null,
      description: (formData.get("description") as string)?.trim(),
      amount: formData.get("amount"),
      receiptNumber: (formData.get("receiptNumber") as string)?.trim() || "",
      payeeName: (formData.get("payeeName") as string)?.trim() || "",
      payeeRfc: (formData.get("payeeRfc") as string)?.trim().toUpperCase() || "",
      period: updDedPeriodValue,
      date: updDedDateValue,
    }

    const validated = FiscalDeductionSchema.parse(rawData)

    const deduction = await prisma.fiscalDeduction.update({
      where: { id },
      data: {
        categoryId: validated.categoryId,
        regime: validated.regime || null,
        description: validated.description,
        amount: validated.amount,
        receiptNumber: validated.receiptNumber || null,
        payeeName: validated.payeeName || null,
        payeeRfc: validated.payeeRfc || null,
        period: validated.period,
        date: validated.date || existing.date,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_DEDUCTION_UPDATED",
      metadata: { entity: "fiscal_deduction", deductionId: id },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, deduction }
  } catch (error: unknown) {
    console.error("Error updateFiscalDeduction:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al actualizar deducción" }
  }
}

export async function deleteFiscalDeduction(id: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.fiscalDeduction.findFirst({
      where: { id, userId: user.id },
    })
    if (!existing) return { success: false, error: "Deducción no encontrada" }

    await prisma.fiscalDeduction.delete({ where: { id } })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_DEDUCTION_DELETED",
      metadata: { entity: "fiscal_deduction", deductionId: id },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true }
  } catch (error: unknown) {
    console.error("Error deleteFiscalDeduction:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al eliminar deducción" }
  }
}

// ============================================
// ISR CALCULATION
// ============================================

export async function recalculateIsr(year: number) {
  try {
    const user = await requireAuth()

    const profile = await prisma.fiscalProfile.findUnique({
      where: { userId: user.id },
    })
    if (!profile) return { success: false, error: "Configura tu perfil fiscal primero" }

    // Fetch all incomes and deductions for the year
    const startOfYear = new Date(year, 0, 1)
    const endOfYear = new Date(year + 1, 0, 1)

    const [incomes, deductions] = await Promise.all([
      prisma.fiscalIncome.findMany({
        where: { userId: user.id, period: { gte: startOfYear, lt: endOfYear } },
      }),
      prisma.fiscalDeduction.findMany({
        where: { userId: user.id, period: { gte: startOfYear, lt: endOfYear } },
      }),
    ])

    // Handle blind deduction for arrendamiento
    const incomeEntries: IncomeEntry[] = incomes.map((i) => ({
      regime: i.regime,
      grossAmount: i.grossAmount,
      isrWithheld: i.isrWithheld,
      period: i.period,
    }))

    const deductionEntries: DeductionEntry[] = deductions.map((d) => ({
      categorySlug: "", // Not needed for ISR calc
      regime: d.regime,
      amount: d.amount,
      period: d.period,
    }))

    // Add blind deduction if applicable
    if (
      profile.regimes.includes("R606_ARRENDAMIENTO") &&
      profile.arrendamientoMode === "BLIND_35"
    ) {
      const arrendamientoIncomes = incomes.filter((i) => i.regime === "R606_ARRENDAMIENTO")
      // Group by month and add blind deduction
      const monthlyArrendamiento = new Map<string, number>()
      for (const inc of arrendamientoIncomes) {
        const key = inc.period.toISOString().slice(0, 7)
        monthlyArrendamiento.set(key, (monthlyArrendamiento.get(key) || 0) + inc.grossAmount)
      }
      for (const [monthKey, total] of monthlyArrendamiento) {
        deductionEntries.push({
          categorySlug: "blind-deduction",
          regime: "R606_ARRENDAMIENTO",
          amount: calculateBlindDeduction(total),
          period: new Date(monthKey + "-01"),
        })
      }
    }

    // Calculate monthly provisional ISR for each month
    const calculations = []
    let previousPayments = 0

    for (let month = 1; month <= 12; month++) {
      const result = calculateMonthlyProvisionalIsr(
        incomeEntries,
        deductionEntries,
        month,
        year,
        previousPayments
      )

      // Only save if there's income for this month or prior months
      if (result.cumulativeIncome > 0) {
        const period = new Date(year, month - 1, 1)

        const calc = await prisma.fiscalIsrCalculation.upsert({
          where: {
            userId_period_isAnnual: {
              userId: user.id,
              period,
              isAnnual: false,
            },
          },
          update: {
            totalIncome: result.cumulativeIncome,
            totalDeductions: result.cumulativeDeductions,
            taxableBase: result.taxableBase,
            lowerLimit: result.lowerLimit,
            surplus: result.surplus,
            surplusRate: result.surplusRate,
            surplusTax: result.surplusTax,
            fixedFee: result.fixedFee,
            grossIsr: result.grossIsr,
            totalWithheld: result.totalWithheld,
            previousPayments,
            isrPayable: result.isrPayable,
            isrInFavor: result.isrInFavor,
          },
          create: {
            userId: user.id,
            period,
            isAnnual: false,
            totalIncome: result.cumulativeIncome,
            totalDeductions: result.cumulativeDeductions,
            taxableBase: result.taxableBase,
            lowerLimit: result.lowerLimit,
            surplus: result.surplus,
            surplusRate: result.surplusRate,
            surplusTax: result.surplusTax,
            fixedFee: result.fixedFee,
            grossIsr: result.grossIsr,
            totalWithheld: result.totalWithheld,
            previousPayments,
            isrPayable: result.isrPayable,
            isrInFavor: result.isrInFavor,
          },
        })

        calculations.push(calc)
        previousPayments += result.isrPayable
      }
    }

    // Annual calculation
    const annualResult = calculateAnnualIsr(incomeEntries, deductionEntries, year)
    const annualPeriod = new Date(year, 0, 1)

    const annualCalc = await prisma.fiscalIsrCalculation.upsert({
      where: {
        userId_period_isAnnual: {
          userId: user.id,
          period: annualPeriod,
          isAnnual: true,
        },
      },
      update: {
        totalIncome: annualResult.totalIncome,
        totalDeductions: annualResult.totalDeductions,
        taxableBase: annualResult.taxableBase,
        lowerLimit: annualResult.lowerLimit,
        surplus: annualResult.surplus,
        surplusRate: annualResult.surplusRate,
        surplusTax: annualResult.surplusTax,
        fixedFee: annualResult.fixedFee,
        grossIsr: annualResult.grossIsr,
        totalWithheld: annualResult.totalWithheld,
        previousPayments: 0,
        isrPayable: annualResult.isrPayable,
        isrInFavor: annualResult.isrInFavor,
      },
      create: {
        userId: user.id,
        period: annualPeriod,
        isAnnual: true,
        totalIncome: annualResult.totalIncome,
        totalDeductions: annualResult.totalDeductions,
        taxableBase: annualResult.taxableBase,
        lowerLimit: annualResult.lowerLimit,
        surplus: annualResult.surplus,
        surplusRate: annualResult.surplusRate,
        surplusTax: annualResult.surplusTax,
        fixedFee: annualResult.fixedFee,
        grossIsr: annualResult.grossIsr,
        totalWithheld: annualResult.totalWithheld,
        previousPayments: 0,
        isrPayable: annualResult.isrPayable,
        isrInFavor: annualResult.isrInFavor,
      },
    })

    calculations.push(annualCalc)

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_ISR_CALCULATED",
      metadata: { entity: "fiscal_isr_calculation", year, monthsCalculated: calculations.length - 1 },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, calculations }
  } catch (error: unknown) {
    console.error("Error recalculateIsr:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al calcular ISR" }
  }
}

// ============================================
// TRANSACTION LINKER
// ============================================

export async function linkTransactionToIncome(transactionId: string, regime: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const transaction = await prisma.transaction.findFirst({
      where: { id: transactionId, userId: user.id },
      include: { typeItem: true },
    })
    if (!transaction) return { success: false, error: "Transacción no encontrada" }

    // Check not already linked
    const existing = await prisma.fiscalIncome.findUnique({
      where: { transactionId },
    })
    if (existing) return { success: false, error: "Esta transacción ya está vinculada a un ingreso fiscal" }

    const period = formData.get("period") as string
    const periodDate = new Date(period + "-15")

    const income = await prisma.fiscalIncome.create({
      data: {
        userId: user.id,
        regime: regime as "R605_SUELDOS" | "R612_EMPRESARIAL" | "R607_ENAJENACION" | "R606_ARRENDAMIENTO" | "R614_INTERESES" | "R611_DIVIDENDOS",
        source: "TRANSACTION",
        transactionId,
        description: transaction.description || `Ingreso vinculado: ${transaction.amount}`,
        grossAmount: transaction.amount,
        isrWithheld: 0,
        netAmount: transaction.amount,
        payerName: null,
        payerRfc: null,
        period: periodDate,
        date: transaction.date,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "FISCAL_INCOME_CREATED",
      metadata: { entity: "fiscal_income", incomeId: income.id, linkedTransactionId: transactionId },
    })

    revalidatePath(FISCAL_PATH)
    return { success: true, income }
  } catch (error: unknown) {
    console.error("Error linkTransactionToIncome:", error)
    return { success: false, error: error instanceof Error ? error.message : "Error al vincular transacción" }
  }
}
