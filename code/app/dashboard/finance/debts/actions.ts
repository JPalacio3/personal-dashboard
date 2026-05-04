"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { InstallmentDebtSchema } from "@/lib/validations/installment"
import { createAuditLog } from "@/lib/audit/logger"

function parseFormData(formData: FormData) {
  const num = (v: FormDataEntryValue | null) =>
    v === null || v === "" ? null : Number(v)

  return {
    name: formData.get("name"),
    kind: formData.get("kind"),
    principal: parseFloat(formData.get("principal") as string),
    currency: formData.get("currency") || "MXN",
    installmentAmount: parseFloat(formData.get("installmentAmount") as string),
    totalInstallments: Number(formData.get("totalInstallments") ?? 0),
    paidInstallments: Number(formData.get("paidInstallments") ?? 0),
    startDate: formData.get("startDate"),
    paymentDay: Number(formData.get("paymentDay") ?? 1),
    creditCardId: formData.get("creditCardId") || null,
    fromAccountId: formData.get("fromAccountId") || null,
    interestRate: num(formData.get("interestRate")) ?? 0,
    notes: formData.get("notes") || null,
  }
}

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value
  return new Date(value + "T12:00:00")
}

export async function createInstallment(formData: FormData) {
  try {
    const user = await requireAuth()
    const data = InstallmentDebtSchema.parse(parseFormData(formData))

    const installment = await prisma.installmentDebt.create({
      data: {
        userId: user.id,
        name: data.name,
        kind: data.kind,
        principal: data.principal,
        currency: data.currency,
        installmentAmount: data.installmentAmount,
        totalInstallments: data.totalInstallments,
        paidInstallments: data.paidInstallments,
        startDate: toDate(data.startDate),
        paymentDay: data.paymentDay,
        creditCardId: data.creditCardId || null,
        fromAccountId: data.fromAccountId || null,
        interestRate: data.interestRate,
        notes: data.notes || null,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "INSTALLMENT_CREATED",
      metadata: {
        installmentId: installment.id,
        name: installment.name,
        kind: installment.kind,
        principal: installment.principal,
        totalInstallments: installment.totalInstallments,
      },
    })

    revalidatePath("/dashboard/finance/debts")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true, installment }
  } catch (error: unknown) {
    console.error("Create installment error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create installment",
    }
  }
}

export async function updateInstallment(installmentId: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const existing = await prisma.installmentDebt.findFirst({
      where: { id: installmentId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Installment not found or access denied" }
    }

    const data = InstallmentDebtSchema.parse(parseFormData(formData))

    const installment = await prisma.installmentDebt.update({
      where: { id: installmentId },
      data: {
        name: data.name,
        kind: data.kind,
        principal: data.principal,
        currency: data.currency,
        installmentAmount: data.installmentAmount,
        totalInstallments: data.totalInstallments,
        paidInstallments: data.paidInstallments,
        startDate: toDate(data.startDate),
        paymentDay: data.paymentDay,
        creditCardId: data.creditCardId || null,
        fromAccountId: data.fromAccountId || null,
        interestRate: data.interestRate,
        notes: data.notes || null,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "INSTALLMENT_UPDATED",
      metadata: { installmentId, changes: data },
    })

    revalidatePath("/dashboard/finance/debts")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    revalidatePath(`/dashboard/finance/debts/${installmentId}`)
    return { success: true, installment }
  } catch (error: unknown) {
    console.error("Update installment error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update installment",
    }
  }
}

export async function deleteInstallment(installmentId: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.installmentDebt.findFirst({
      where: { id: installmentId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Installment not found or access denied" }
    }

    await prisma.installmentDebt.update({
      where: { id: installmentId },
      data: { deletedAt: new Date(), isActive: false },
    })

    await createAuditLog({
      userId: user.id,
      action: "INSTALLMENT_DELETED",
      metadata: { installmentId, name: existing.name },
    })

    revalidatePath("/dashboard/finance/debts")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true }
  } catch (error: unknown) {
    console.error("Delete installment error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete installment",
    }
  }
}

export async function markInstallmentPaid(installmentId: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.installmentDebt.findFirst({
      where: { id: installmentId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Installment not found or access denied" }
    }

    if (existing.paidInstallments >= existing.totalInstallments) {
      return { success: false, error: "Todas las mensualidades ya fueron pagadas" }
    }

    const next = existing.paidInstallments + 1
    const installment = await prisma.installmentDebt.update({
      where: { id: installmentId },
      data: {
        paidInstallments: next,
        // auto-deactivate when fully paid
        isActive: next < existing.totalInstallments,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "INSTALLMENT_PAID",
      metadata: {
        installmentId,
        name: installment.name,
        paidInstallments: installment.paidInstallments,
        totalInstallments: installment.totalInstallments,
      },
    })

    revalidatePath("/dashboard/finance/debts")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    revalidatePath(`/dashboard/finance/debts/${installmentId}`)
    return { success: true, installment }
  } catch (error: unknown) {
    console.error("Mark installment paid error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to mark installment paid",
    }
  }
}

export async function toggleInstallmentActive(installmentId: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.installmentDebt.findFirst({
      where: { id: installmentId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Installment not found or access denied" }
    }

    const installment = await prisma.installmentDebt.update({
      where: { id: installmentId },
      data: { isActive: !existing.isActive },
    })

    await createAuditLog({
      userId: user.id,
      action: "INSTALLMENT_UPDATED",
      metadata: { installmentId, toggledActive: installment.isActive },
    })

    revalidatePath("/dashboard/finance/debts")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true, installment }
  } catch (error: unknown) {
    console.error("Toggle installment error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to toggle installment",
    }
  }
}
