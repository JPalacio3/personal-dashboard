import { prisma } from "@/lib/db/prisma"
import { collectReminderCandidates } from "./reminders"
import { isFcmConfigured, sendPush } from "./fcm-sender"

/**
 * Orquestador del cron B2: recolecta candidatos, los filtra por preferencias
 * y dedup, y entrega los push a los dispositivos del usuario.
 */

export interface DispatchResult {
  candidates: number // reminders detectados para hoy
  sent: number // notificaciones entregadas (≥1 dispositivo) y registradas
  pushDelivered: number // push individuales aceptados por FCM
  skippedPref: number // saltadas porque el toggle del kind está apagado
  skippedDuplicate: number // ya enviadas hoy (NotificationLog)
  skippedNoDevice: number // el usuario no tiene dispositivo con FCM token
  invalidTokensCleared: number // tokens muertos limpiados de SyncDevice
  fcmConfigured: boolean
}

/** UTC midnight del día calendario de `d` — clave estable de dedup diario. */
function dateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}

export async function runReminderDispatch(
  now: Date = new Date()
): Promise<DispatchResult> {
  const candidates = await collectReminderCandidates(now)
  const result: DispatchResult = {
    candidates: candidates.length,
    sent: 0,
    pushDelivered: 0,
    skippedPref: 0,
    skippedDuplicate: 0,
    skippedNoDevice: 0,
    invalidTokensCleared: 0,
    fcmConfigured: isFcmConfigured(),
  }
  if (candidates.length === 0 || !result.fcmConfigured) return result

  const sentOn = dateOnly(now)
  const userIds = [...new Set(candidates.map((c) => c.userId))]

  // Toggles apagados (ausencia de fila = habilitado).
  const disabledPrefs = await prisma.notificationPreference.findMany({
    where: { userId: { in: userIds }, pushEnabled: false },
    select: { userId: true, kind: true },
  })
  const disabled = new Set(disabledPrefs.map((p) => `${p.userId}|${p.kind}`))

  // Notificaciones ya enviadas hoy (dedup).
  const todaysLogs = await prisma.notificationLog.findMany({
    where: { userId: { in: userIds }, sentOn },
    select: { userId: true, kind: true, entityId: true },
  })
  const alreadySent = new Set(
    todaysLogs.map((l) => `${l.userId}|${l.kind}|${l.entityId}`)
  )

  // Dispositivos activos con FCM token, agrupados por usuario.
  const devices = await prisma.syncDevice.findMany({
    where: { userId: { in: userIds }, revokedAt: null, fcmToken: { not: null } },
    select: { id: true, userId: true, fcmToken: true },
  })
  const devicesByUser = new Map<string, typeof devices>()
  for (const d of devices) {
    const arr = devicesByUser.get(d.userId) ?? []
    arr.push(d)
    devicesByUser.set(d.userId, arr)
  }

  for (const c of candidates) {
    if (disabled.has(`${c.userId}|${c.kind}`)) {
      result.skippedPref++
      continue
    }
    const dedupKey = `${c.userId}|${c.kind}|${c.entityId}`
    if (alreadySent.has(dedupKey)) {
      result.skippedDuplicate++
      continue
    }
    const userDevices = devicesByUser.get(c.userId) ?? []
    if (userDevices.length === 0) {
      result.skippedNoDevice++
      continue
    }

    let delivered = 0
    for (const device of userDevices) {
      const res = await sendPush({
        fcmToken: device.fcmToken as string,
        kind: c.kind,
        module: c.module,
        entityId: c.entityId,
        title: c.title,
        body: c.body,
      })
      if (res.ok) {
        delivered++
      } else if (res.tokenInvalid) {
        await prisma.syncDevice.update({
          where: { id: device.id },
          data: { fcmToken: null, fcmTokenUpdatedAt: new Date() },
        })
        result.invalidTokensCleared++
      }
    }

    if (delivered > 0) {
      await prisma.notificationLog.create({
        data: {
          userId: c.userId,
          kind: c.kind,
          entityId: c.entityId,
          sentOn,
          title: c.title,
          body: c.body,
          deviceCount: delivered,
        },
      })
      alreadySent.add(dedupKey) // evita reenvío dentro del mismo run
      result.sent++
      result.pushDelivered += delivered
    }
  }

  return result
}
