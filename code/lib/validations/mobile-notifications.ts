import { z } from "zod"

/**
 * Valores del enum Prisma `NotificationKind`. Se mantiene como const tuple
 * para validar sin acoplar el enum generado de Prisma a la capa de validación.
 */
export const NOTIFICATION_KINDS = [
  "WORKOUT_REMINDER",
  "WORKOUT_STREAK_RISK",
  "ACHIEVEMENT_UNLOCKED",
  "MEAL_REMINDER",
  "WATER_REMINDER",
  "BILL_DUE",
  "INSTALLMENT_DUE",
  "FAMILY_EVENT",
  "FAMILY_REMINDER",
] as const

export type NotificationKindValue = (typeof NOTIFICATION_KINDS)[number]

export const NotificationKindEnum = z.enum(NOTIFICATION_KINDS)

/**
 * Body de `PUT /api/mobile/notifications/token`.
 * El cliente Android envía solo el FCM registration token; el `deviceId` y la
 * `platform` se derivan del JWT mobile, nunca del body.
 */
export const RegisterFcmTokenRequest = z.object({
  fcmToken: z.string().min(1).max(4096),
})
export type RegisterFcmTokenRequest = z.infer<typeof RegisterFcmTokenRequest>

/**
 * Body de `PUT /api/mobile/notifications/preferences`.
 * Lista parcial de toggles — solo los `kind` presentes se actualizan (upsert),
 * el resto queda intacto.
 */
export const UpdateNotificationPreferencesRequest = z.object({
  preferences: z
    .array(
      z.object({
        kind: NotificationKindEnum,
        pushEnabled: z.boolean(),
      })
    )
    .min(1)
    .max(NOTIFICATION_KINDS.length),
})
export type UpdateNotificationPreferencesRequest = z.infer<
  typeof UpdateNotificationPreferencesRequest
>
