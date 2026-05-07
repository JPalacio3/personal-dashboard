"use server"

import { revalidatePath } from "next/cache"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { createAuditLog } from "@/lib/audit/logger"
import {
  addMeasurement,
  deleteMeasurement,
  type BodyMeasurementInput,
} from "@/lib/nutrition/body"
import { BodyMeasurementSchema } from "@/lib/validations/water-body"
import { z } from "zod"

const ProfileUpdateSchema = z.object({
  heightCm: z.number().min(50).max(280).nullable().optional(),
  targetWeightKg: z.number().min(20).max(400).nullable().optional(),
})

export async function createBodyMeasurement(input: unknown) {
  try {
    const user = await requireAuth()
    const parsed = BodyMeasurementSchema.parse(input)
    const data: BodyMeasurementInput = {
      date: new Date(parsed.date),
      weightKg: parsed.weightKg ?? null,
      bodyFatPercent: parsed.bodyFatPercent ?? null,
      waistCm: parsed.waistCm ?? null,
      hipCm: parsed.hipCm ?? null,
      chestCm: parsed.chestCm ?? null,
      armCm: parsed.armCm ?? null,
      thighCm: parsed.thighCm ?? null,
      neckCm: parsed.neckCm ?? null,
      restingHeartRate: parsed.restingHeartRate ?? null,
      notes: parsed.notes ?? null,
    }
    const measurement = await addMeasurement(user.id, data)
    await createAuditLog({
      userId: user.id,
      action: "BODY_MEASUREMENT_CREATED",
      metadata: { measurementId: measurement.id },
    })
    revalidatePath("/dashboard/nutrition")
    revalidatePath("/dashboard/nutrition/body")
    return { success: true, measurement }
  } catch (error) {
    console.error("createBodyMeasurement error:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error guardando medición",
    }
  }
}

export async function removeBodyMeasurement(id: string) {
  try {
    const user = await requireAuth()
    const ok = await deleteMeasurement(user.id, id)
    if (!ok) return { success: false, error: "No se encontró la medición" }
    await createAuditLog({
      userId: user.id,
      action: "BODY_MEASUREMENT_DELETED",
      metadata: { measurementId: id },
    })
    revalidatePath("/dashboard/nutrition/body")
    return { success: true }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error eliminando",
    }
  }
}

export async function updateBodyProfile(input: unknown) {
  try {
    const user = await requireAuth()
    const data = ProfileUpdateSchema.parse(input)
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        heightCm: data.heightCm ?? undefined,
        targetWeightKg: data.targetWeightKg ?? undefined,
      },
      select: { id: true, heightCm: true, targetWeightKg: true },
    })
    await createAuditLog({
      userId: user.id,
      action: "USER_PROFILE_UPDATED",
      metadata: { fields: Object.keys(data) },
    })
    revalidatePath("/dashboard/nutrition/body")
    return { success: true, profile: updated }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Error actualizando perfil",
    }
  }
}
