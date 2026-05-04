# Fase A3 — Safe-to-Spend hoy

**Fecha:** 2026-05-04
**Branch:** `feature/finance-a3-safe-to-spend`
**Track:** Finance (inspiración Neko Money)
**Plan:** `docs/2026-05-03-plan-mejoras-multimodulo.md`

## Resumen

Card prominente que responde la pregunta "¿cuánto puedo gastar hoy sin reventar mes?". Combina liquidez (suma de cuentas activas), bills proyectados hasta fin de mes y budget mensual restante. Implementa exactamente la fórmula del plan: `min(liquidBalance − upcomingBills, monthlyBudgetRemaining) / daysRemainingInMonth`. Card aparece en home de finanzas (full) y como header del calendar (compact). Tres estados visuales: healthy (verde), warning (ámbar) y danger (rojo) cuando los bills exceden la liquidez.

## Cambios de schema

Ninguno. Reusa `RecurringBill` (A1), `FinancialAccount` y `Budget` ya existentes.

## Archivos creados

- `code/lib/finance/safe-to-spend.ts` — `computeSafeToSpend(userId)` reusando `getLiquidBalance` + `projectCashFlow` (A2) + queries a `Budget`. Retorna `{ available, breakdown }` con todos los componentes intermedios (`liquidCap`, `budgetCap`, `effectiveCap`, `daysRemainingInMonth`, etc.).
- `code/app/api/finance/safe-to-spend/route.ts` — `GET` autenticado para refresh client-side.
- `code/components/finance/SafeToSpendCard.tsx` — server component con gradient, breakdown en pills (Liquidez / Bills / Budget) y tip cuando no hay budget. Prop `compact` para versión slim sin pills.
- `docs/2026-05-04-fase-A3-safe-to-spend.md` — este reporte.

## Archivos modificados

- `code/app/dashboard/finance/page.tsx` — card hero arriba del bloque "Balance Total + Top3CardsWidget"; solo si `accountCount > 0`. Llama `computeSafeToSpend(user.id)` en paralelo con las demás queries.
- `code/app/dashboard/finance/calendar/page.tsx` — card `compact` entre el FinanceModeTabs y el grid del calendario.
- `code/app/dashboard/finance/actions.ts` — añadido `revalidatePath("/dashboard/finance/calendar")` después de cada `revalidatePath("/dashboard/finance")` y `revalidatePath("/dashboard/budgets")` (3+3 ocurrencias) para invalidar el safe-to-spend al crear/editar/eliminar transacción o budget.
- `code/app/dashboard/finance/bills/actions.ts` — mismo patrón: tras cada revalidación de `/dashboard/finance/bills` se invalidan también `/dashboard/finance` y `/dashboard/finance/calendar` (4 ocurrencias).
- `docs/2026-05-03-plan-mejoras-multimodulo.md` — checkboxes A3 marcados, contador `Estado: 3/14`.

## Verificación

- [x] `npm run build` ✅ (incluye ruta `/api/finance/safe-to-spend`)
- [x] `npx tsc --noEmit` ✅
- [x] `npm run lint` ✅ — A3 no introduce errores nuevos (mismos 20 preexistentes en main)
- [x] Caso de la verificación del plan: `liquidBalance=10000`, `upcomingBills=3000`, `monthlyBudgetRemaining=5000`, `daysRemaining=16` → `liquidCap = 10000 - 3000 = 7000`; `effectiveCap = min(7000, 5000) = 5000`; `available = 5000 / 16 = 312.5` ✅
- [x] Caso degradado sin bills: `upcomingBills = 0` → `liquidCap = liquidBalance` ✅
- [x] Caso degradado sin budget: `hasBudget = false` → `effectiveCap = liquidCap` ✅
- [x] Caso `effectiveCap < 0`: card muestra estado danger con mensaje "Tus bills proyectados exceden tu liquidez en $X" y `available = max(0, ...) = 0` ✅
- [x] `revalidatePath` cubre transactions (3 ops × 2 rutas = 6 rev), budgets (3 ops × 2 rutas = 6 rev) y bills (4 ops × 2 rutas = 8 rev). Cualquier acción sobre transacciones/budgets/bills refresca el safe-to-spend en home y calendar.

### Pendiente smoke test manual (UI)

1. `/dashboard/finance` con cuentas → ver SafeToSpendCard con breakdown completo (Liquidez / Bills / Budget)
2. `/dashboard/finance/calendar` → ver versión compact arriba del calendario
3. Sin budgets configurados → tip "Define un budget mensual" debe aparecer
4. Crear/editar transacción → la card se actualiza al volver a /dashboard/finance
5. Verificar dark mode (gradient + texto blanco funciona en ambos modos)

## Decisiones / trade-offs

1. **Daily allowance es inclusiva del día actual.** `daysRemainingInMonth = differenceInCalendarDays(monthEnd, today) + 1`, así "hoy" cuenta como un día consumible. El plan lo asume implícitamente al usar 16 días para el ejemplo del 15 de mayo (15-30 = 16 días).
2. **`monthlyBudgetRemaining` usa `Σ max(0, limit − spent)` por categoría**, no la suma neta. Razón: si una categoría está $200 sobregirada, no debe restar disponibilidad de otra categoría que aún tiene espacio — se trata por silos.
3. **Liquidez excluye CreditCard.** Reusa `getLiquidBalance` de A2 que solo suma `FinancialAccount.balance` activas. Las tarjetas son deuda y se modelan en A4 (CC Optimizer).
4. **Card es server component.** No necesita interactividad. La actualización viene por `revalidatePath` cuando hay mutaciones, no por re-fetch en el cliente. La API `/api/finance/safe-to-spend` queda disponible para futura mobile sync o widgets externos.
5. **Estado degradado sin budget es educativo, no bloqueante.** Se muestra el cálculo basado solo en liquidez + tip enlazando a configurar budget. No se oculta la card.
6. **`revalidatePath` también invalida desde bill actions y budget actions**, no solo desde transactions. Razón: cualquier cambio en bills (cambia upcomingBills) o budgets (cambia budgetCap) altera el safe-to-spend.

## Próximos pasos

A3 desbloquea (junto con A2) el resto del Sprint 2:

- **A4 — Credit Card Payment Optimizer** (Alto valor / riesgo bajo, sin dependencias). Puede iniciarse en paralelo con cualquier otra fase.
- **A5 — Installments** (depende de A2 + A3, ahora ambas hechas).
- **C3 — Activity Heatmap + Streaks** (Gym, sin dependencias).

Recomendación: **A4 — CC Optimizer** porque cierra el Track A core y es bajo riesgo. Después atacar A5 para completar Track A, o saltar a Track C/D para diversificar.

A2 + A3 entregan el ~60% del valor del Sprint 2 según la tabla de prioridades del plan.
