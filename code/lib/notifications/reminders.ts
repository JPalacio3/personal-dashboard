import { addDays, differenceInCalendarDays, endOfDay, startOfDay } from "date-fns"
import { prisma } from "@/lib/db/prisma"
import type { NotificationKind } from "@prisma/client"
import { getNextDueDate } from "@/lib/finance/bills"
import { getNextInstallmentDate } from "@/lib/finance/installments"
import type { NotificationModule } from "./fcm-sender"

/**
 * Evaluadores de reminders del cron B2. Cada evaluador recorre un módulo y
 * produce los `ReminderCandidate` que deben notificarse HOY. La decisión de a
 * quién entregar (preferencias, dispositivos, dedup) la toma `dispatch.ts`.
 */

export interface ReminderCandidate {
  userId: string
  kind: NotificationKind
  module: NotificationModule
  entityId: string
  title: string
  body: string
}

/** Días de antelación fijos para los kinds sin campo de antelación propio. */
const INSTALLMENT_REMINDER_DAYS = 3
const EVENT_REMINDER_DAYS = 1

function money(amount: number, currency: string): string {
  return `${amount.toFixed(2)} ${currency}`
}

function pluralDias(n: number): string {
  return n === 1 ? "1 día" : `${n} días`
}

/** BILL_DUE — bills recurrentes que vencen en exactamente `reminderDaysBefore` días. */
async function evalBills(today: Date): Promise<ReminderCandidate[]> {
  const bills = await prisma.recurringBill.findMany({
    where: { isActive: true, deletedAt: null },
  })
  const out: ReminderCandidate[] = []
  for (const bill of bills) {
    const next = getNextDueDate(bill, today)
    if (!next) continue
    if (differenceInCalendarDays(next, today) !== bill.reminderDaysBefore) continue
    const lead = bill.reminderDaysBefore
    out.push({
      userId: bill.userId,
      kind: "BILL_DUE",
      module: "finance",
      entityId: bill.id,
      title:
        lead === 0
          ? `${bill.name} vence hoy`
          : `${bill.name} vence en ${pluralDias(lead)}`,
      body: money(bill.amount, bill.currency),
    })
  }
  return out
}

/** INSTALLMENT_DUE — cuotas de MSI/deuda cuyo próximo pago cae en 3 días. */
async function evalInstallments(today: Date): Promise<ReminderCandidate[]> {
  const installments = await prisma.installmentDebt.findMany({
    where: { isActive: true, deletedAt: null },
  })
  const out: ReminderCandidate[] = []
  for (const inst of installments) {
    const next = getNextInstallmentDate(inst)
    if (!next) continue
    if (differenceInCalendarDays(next, today) !== INSTALLMENT_REMINDER_DAYS) continue
    const n = inst.paidInstallments + 1
    out.push({
      userId: inst.userId,
      kind: "INSTALLMENT_DUE",
      module: "finance",
      entityId: inst.id,
      title: `Pago de ${inst.name} en ${pluralDias(INSTALLMENT_REMINDER_DAYS)}`,
      body: `Cuota ${n}/${inst.totalInstallments} · ${money(inst.installmentAmount, inst.currency)}`,
    })
  }
  return out
}

/** FAMILY_EVENT — eventos del family CRM que ocurren mañana. */
async function evalEvents(today: Date): Promise<ReminderCandidate[]> {
  const events = await prisma.event.findMany({
    where: {
      deletedAt: null,
      date: { gte: today, lte: endOfDay(addDays(today, EVENT_REMINDER_DAYS)) },
    },
  })
  const out: ReminderCandidate[] = []
  for (const ev of events) {
    if (differenceInCalendarDays(ev.date, today) !== EVENT_REMINDER_DAYS) continue
    out.push({
      userId: ev.userId,
      kind: "FAMILY_EVENT",
      module: "family",
      entityId: ev.id,
      title: `${ev.title} es mañana`,
      body: ev.location ?? "Evento próximo",
    })
  }
  return out
}

/** FAMILY_REMINDER — recordatorios del family CRM con vencimiento hoy. */
async function evalReminders(today: Date): Promise<ReminderCandidate[]> {
  const reminders = await prisma.reminder.findMany({
    where: {
      completed: false,
      deletedAt: null,
      dueDate: { gte: startOfDay(today), lte: endOfDay(today) },
    },
  })
  return reminders.map((r) => ({
    userId: r.userId,
    kind: "FAMILY_REMINDER" as const,
    module: "family" as const,
    entityId: r.id,
    title: r.title,
    body: r.description ?? "Recordatorio para hoy",
  }))
}

/**
 * Recolecta todos los candidatos a notificar hoy, en todos los módulos.
 *
 * Cobertura actual: BILL_DUE, INSTALLMENT_DUE, FAMILY_EVENT, FAMILY_REMINDER
 * — los kinds con una fecha de disparo derivable de un modelo de datos.
 * Los kinds de gym/nutrición (WORKOUT_REMINDER, MEAL_REMINDER, WATER_REMINDER,
 * etc.) requieren una hora configurable por usuario o son event-driven; se
 * conectarán cuando exista esa configuración.
 */
export async function collectReminderCandidates(
  now: Date = new Date()
): Promise<ReminderCandidate[]> {
  const today = startOfDay(now)
  const groups = await Promise.all([
    evalBills(today),
    evalInstallments(today),
    evalEvents(today),
    evalReminders(today),
  ])
  return groups.flat()
}
