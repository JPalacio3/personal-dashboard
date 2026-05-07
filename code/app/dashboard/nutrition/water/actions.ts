"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { createAuditLog } from "@/lib/audit/logger"
import {
  addWaterIntake,
  deleteWaterIntake,
  updateWaterGoal,
} from "@/lib/nutrition/water"
import { WaterIntakeSchema, WaterGoalSchema } from "@/lib/validations/water-body"

export async function logWaterIntake(input: {
  amountMl: number
  source?: string
  date?: string
}) {
  try {
    const user = await requireAuth()
    const { amountMl, source, date } = WaterIntakeSchema.parse(input)
    const intake = await addWaterIntake(
      user.id,
      amountMl,
      source ?? "manual",
      date ? new Date(date) : new Date()
    )
    await createAuditLog({
      userId: user.id,
      action: "WATER_INTAKE_CREATED",
      metadata: { intakeId: intake.id, amountMl, source: source ?? "manual" },
    })
    revalidatePath("/dashboard/nutrition")
    revalidatePath("/dashboard/nutrition/water")
    return { success: true, intake }
  } catch (error) {
    console.error("logWaterIntake error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "No se pudo registrar el agua",
    }
  }
}

export async function removeWaterIntake(id: string) {
  try {
    const user = await requireAuth()
    const ok = await deleteWaterIntake(user.id, id)
    if (!ok) return { success: false, error: "No se encontró el registro" }
    await createAuditLog({
      userId: user.id,
      action: "WATER_INTAKE_DELETED",
      metadata: { intakeId: id },
    })
    revalidatePath("/dashboard/nutrition")
    revalidatePath("/dashboard/nutrition/water")
    return { success: true }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error eliminando",
    }
  }
}

export async function updateGoal(input: {
  dailyGoalMl?: number
  reminderIntervalHours?: number
}) {
  try {
    const user = await requireAuth()
    const data = WaterGoalSchema.parse(input)
    const goal = await updateWaterGoal(user.id, data)
    await createAuditLog({
      userId: user.id,
      action: "WATER_GOAL_UPDATED",
      metadata: { ...data },
    })
    revalidatePath("/dashboard/nutrition/water")
    return { success: true, goal }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error actualizando meta",
    }
  }
}
