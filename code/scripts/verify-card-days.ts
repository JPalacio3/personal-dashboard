/**
 * Quick sanity check for calculateDaysToPayment across edge cases.
 * Standalone copy of the pure functions from `lib/finance/card-utils.ts`
 * (avoids pulling in Prisma when running outside Next.js).
 *
 * Run: npx ts-node --transpile-only scripts/verify-card-days.ts
 */
import { addMonths, differenceInCalendarDays, startOfDay } from "date-fns"

function clampDayToMonth(year: number, monthZeroIdx: number, day: number): Date {
  const lastDay = new Date(year, monthZeroIdx + 1, 0).getDate()
  return new Date(year, monthZeroIdx, Math.min(day, lastDay))
}

function calculateDaysToPayment(cutoffDay: number, paymentDay: number, today: Date): number {
  const t = startOfDay(today)
  const cutoffThisMonth = clampDayToMonth(t.getFullYear(), t.getMonth(), cutoffDay)
  const nextCutoff =
    differenceInCalendarDays(cutoffThisMonth, t) >= 0
      ? cutoffThisMonth
      : (() => {
          const nm = addMonths(t, 1)
          return clampDayToMonth(nm.getFullYear(), nm.getMonth(), cutoffDay)
        })()
  const paymentAnchor = paymentDay > cutoffDay ? nextCutoff : addMonths(nextCutoff, 1)
  const paymentDate = clampDayToMonth(
    paymentAnchor.getFullYear(),
    paymentAnchor.getMonth(),
    paymentDay,
  )
  return Math.max(0, differenceInCalendarDays(paymentDate, t))
}

function isAfterCutoff(cutoffDay: number, today: Date): boolean {
  const t = startOfDay(today)
  const cutoffThisMonth = clampDayToMonth(t.getFullYear(), t.getMonth(), cutoffDay)
  const lastCutoff =
    differenceInCalendarDays(t, cutoffThisMonth) >= 0
      ? cutoffThisMonth
      : (() => {
          const pm = addMonths(t, -1)
          return clampDayToMonth(pm.getFullYear(), pm.getMonth(), cutoffDay)
        })()
  const daysSinceCutoff = differenceInCalendarDays(t, lastCutoff)
  return daysSinceCutoff > 0 && daysSinceCutoff <= 20
}

interface Case {
  label: string
  today: Date
  cutoff: number
  payment: number
  expectedDays: number
  expectedAfterCutoff: boolean
}

const cases: Case[] = [
  // paymentDay > cutoffDay (pago mismo mes que el corte)
  { label: "5/25 · hoy 3 mayo (pre-corte, lastCutoff=5 abr → 28d)", today: new Date(2026, 4, 3), cutoff: 5, payment: 25, expectedDays: 22, expectedAfterCutoff: false },
  { label: "5/25 · hoy 5 mayo (día corte)", today: new Date(2026, 4, 5), cutoff: 5, payment: 25, expectedDays: 20, expectedAfterCutoff: false },
  { label: "5/25 · hoy 6 mayo (post-corte, daysSince=1)", today: new Date(2026, 4, 6), cutoff: 5, payment: 25, expectedDays: 50, expectedAfterCutoff: true },
  { label: "5/25 · hoy 10 mayo (daysSince=5)", today: new Date(2026, 4, 10), cutoff: 5, payment: 25, expectedDays: 46, expectedAfterCutoff: true },
  { label: "5/25 · hoy 25 mayo (daysSince=20, en límite)", today: new Date(2026, 4, 25), cutoff: 5, payment: 25, expectedDays: 31, expectedAfterCutoff: true },
  { label: "5/25 · hoy 31 mayo (daysSince=26, fuera de ventana)", today: new Date(2026, 4, 31), cutoff: 5, payment: 25, expectedDays: 25, expectedAfterCutoff: false },

  // paymentDay < cutoffDay (pago mes siguiente al corte)
  { label: "25/10 · hoy 3 mayo (lastCutoff=25 abr, daysSince=8 → true)", today: new Date(2026, 4, 3), cutoff: 25, payment: 10, expectedDays: 38, expectedAfterCutoff: true },
  { label: "25/10 · hoy 25 mayo (día corte)", today: new Date(2026, 4, 25), cutoff: 25, payment: 10, expectedDays: 16, expectedAfterCutoff: false },
  { label: "25/10 · hoy 26 mayo (daysSince=1)", today: new Date(2026, 4, 26), cutoff: 25, payment: 10, expectedDays: 45, expectedAfterCutoff: true },
  { label: "25/10 · hoy 10 mayo (lastCutoff=25 abr, daysSince=15)", today: new Date(2026, 4, 10), cutoff: 25, payment: 10, expectedDays: 31, expectedAfterCutoff: true },

  // Cruce de año
  { label: "5/25 · hoy 28 dic 2026 (daysSince=23 → false)", today: new Date(2026, 11, 28), cutoff: 5, payment: 25, expectedDays: 28, expectedAfterCutoff: false },

  // Febrero no bisiesto + cutoff 30 (debe clampear)
  { label: "30/15 · hoy 27 feb 2026 (lastCutoff=30 ene, daysSince=28 → false)", today: new Date(2026, 1, 27), cutoff: 30, payment: 15, expectedDays: 16, expectedAfterCutoff: false },
  { label: "30/15 · hoy 28 feb 2026 (día corte clampado)", today: new Date(2026, 1, 28), cutoff: 30, payment: 15, expectedDays: 15, expectedAfterCutoff: false },
  { label: "30/15 · hoy 1 mar 2026 (lastCutoff=28 feb, daysSince=1 → true)", today: new Date(2026, 2, 1), cutoff: 30, payment: 15, expectedDays: 45, expectedAfterCutoff: true },

  // Cutoff 31 + enero
  { label: "31/20 · hoy 31 ene 2026 (día corte)", today: new Date(2026, 0, 31), cutoff: 31, payment: 20, expectedDays: 20, expectedAfterCutoff: false },
  { label: "31/20 · hoy 1 feb 2026 (lastCutoff=31 ene, daysSince=1)", today: new Date(2026, 1, 1), cutoff: 31, payment: 20, expectedDays: 47, expectedAfterCutoff: true },
]

let passed = 0
let failed = 0

for (const c of cases) {
  const days = calculateDaysToPayment(c.cutoff, c.payment, c.today)
  const after = isAfterCutoff(c.cutoff, c.today)
  const ok = days === c.expectedDays && after === c.expectedAfterCutoff
  if (ok) {
    passed++
    console.log(`✓ ${c.label} → ${days}d, after=${after}`)
  } else {
    failed++
    console.log(
      `✗ ${c.label} → got ${days}d/after=${after}, expected ${c.expectedDays}d/after=${c.expectedAfterCutoff}`,
    )
  }
}

console.log(`\n${passed}/${passed + failed} passed (${failed} failed)`)
process.exit(failed === 0 ? 0 : 1)
