"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { RecurringBillSchema } from "@/lib/validations/bill"
import { createAuditLog } from "@/lib/audit/logger"

function parseFormData(formData: FormData) {
  const num = (v: FormDataEntryValue | null) =>
    v === null || v === "" ? null : Number(v)
  const bool = (v: FormDataEntryValue | null) => v === "on" || v === "true"

  return {
    name: formData.get("name"),
    kind: formData.get("kind"),
    amount: parseFloat(formData.get("amount") as string),
    currency: formData.get("currency") || "MXN",
    frequency: formData.get("frequency"),
    dayOfMonth: num(formData.get("dayOfMonth")),
    dayOfWeek: num(formData.get("dayOfWeek")),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate") || null,
    fromAccountId: formData.get("fromAccountId") || null,
    creditCardId: formData.get("creditCardId") || null,
    categoryId: formData.get("categoryId") || null,
    isAutoCharge: bool(formData.get("isAutoCharge")),
    reminderDaysBefore: Number(formData.get("reminderDaysBefore") ?? 3),
    isIncome: bool(formData.get("isIncome")),
    notes: formData.get("notes") || null,
    icon: formData.get("icon") || null,
    color: formData.get("color") || null,
  }
}

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value
  // Anchor at noon to avoid timezone drift around DST boundaries
  return new Date(value + "T12:00:00")
}

export async function createBill(formData: FormData) {
  try {
    const user = await requireAuth()
    const data = RecurringBillSchema.parse(parseFormData(formData))

    const bill = await prisma.recurringBill.create({
      data: {
        userId: user.id,
        name: data.name,
        kind: data.kind,
        amount: data.amount,
        currency: data.currency,
        frequency: data.frequency,
        dayOfMonth: data.dayOfMonth ?? null,
        dayOfWeek: data.dayOfWeek ?? null,
        startDate: toDate(data.startDate),
        endDate: data.endDate ? toDate(data.endDate) : null,
        fromAccountId: data.fromAccountId || null,
        creditCardId: data.creditCardId || null,
        categoryId: data.categoryId || null,
        isAutoCharge: data.isAutoCharge,
        reminderDaysBefore: data.reminderDaysBefore,
        isIncome: data.isIncome,
        notes: data.notes || null,
        icon: data.icon || null,
        color: data.color || null,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "BILL_CREATED",
      metadata: { billId: bill.id, name: bill.name, amount: bill.amount, frequency: bill.frequency },
    })

    revalidatePath("/dashboard/finance/bills")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true, bill }
  } catch (error: unknown) {
    console.error("Create bill error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to create bill" }
  }
}

export async function updateBill(billId: string, formData: FormData) {
  try {
    const user = await requireAuth()

    const existing = await prisma.recurringBill.findFirst({
      where: { id: billId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Bill not found or access denied" }
    }

    const data = RecurringBillSchema.parse(parseFormData(formData))

    const bill = await prisma.recurringBill.update({
      where: { id: billId },
      data: {
        name: data.name,
        kind: data.kind,
        amount: data.amount,
        currency: data.currency,
        frequency: data.frequency,
        dayOfMonth: data.dayOfMonth ?? null,
        dayOfWeek: data.dayOfWeek ?? null,
        startDate: toDate(data.startDate),
        endDate: data.endDate ? toDate(data.endDate) : null,
        fromAccountId: data.fromAccountId || null,
        creditCardId: data.creditCardId || null,
        categoryId: data.categoryId || null,
        isAutoCharge: data.isAutoCharge,
        reminderDaysBefore: data.reminderDaysBefore,
        isIncome: data.isIncome,
        notes: data.notes || null,
        icon: data.icon || null,
        color: data.color || null,
      },
    })

    await createAuditLog({
      userId: user.id,
      action: "BILL_UPDATED",
      metadata: { billId, changes: data },
    })

    revalidatePath("/dashboard/finance/bills")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    revalidatePath(`/dashboard/finance/bills/${billId}`)
    return { success: true, bill }
  } catch (error: unknown) {
    console.error("Update bill error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to update bill" }
  }
}

export async function deleteBill(billId: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.recurringBill.findFirst({
      where: { id: billId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Bill not found or access denied" }
    }

    await prisma.recurringBill.update({
      where: { id: billId },
      data: { deletedAt: new Date(), isActive: false },
    })

    await createAuditLog({
      userId: user.id,
      action: "BILL_DELETED",
      metadata: { billId, name: existing.name },
    })

    revalidatePath("/dashboard/finance/bills")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true }
  } catch (error: unknown) {
    console.error("Delete bill error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to delete bill" }
  }
}

export async function toggleBillActive(billId: string) {
  try {
    const user = await requireAuth()

    const existing = await prisma.recurringBill.findFirst({
      where: { id: billId, userId: user.id, deletedAt: null },
    })
    if (!existing) {
      return { success: false, error: "Bill not found or access denied" }
    }

    const bill = await prisma.recurringBill.update({
      where: { id: billId },
      data: { isActive: !existing.isActive },
    })

    await createAuditLog({
      userId: user.id,
      action: "BILL_UPDATED",
      metadata: { billId, toggledActive: bill.isActive },
    })

    revalidatePath("/dashboard/finance/bills")
    revalidatePath("/dashboard/finance")
    revalidatePath("/dashboard/finance/calendar")
    return { success: true, bill }
  } catch (error: unknown) {
    console.error("Toggle bill error:", error)
    return { success: false, error: error instanceof Error ? error.message : "Failed to toggle bill" }
  }
}
