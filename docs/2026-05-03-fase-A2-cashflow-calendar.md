# Fase A2 — Cash Flow Calendar (hub central)

**Fecha:** 2026-05-03
**Branch:** `feature/finance-a2-cashflow-calendar`
**Track:** Finance (inspiración Neko Money)
**Plan:** `docs/2026-05-03-plan-mejoras-multimodulo.md`

## Resumen

Calendario mensual que combina los `RecurringBill` introducidos en A1 con el balance líquido actual del usuario para proyectar día a día el cash flow. Cada celda muestra ingresos esperados, egresos y balance proyectado, con coloreo neutro (verde día neto +, rosa día neto −, ámbar si la proyección queda por debajo de 0). Click en un día abre un drawer con detalle de bills, agrupados por ingreso/egreso. Sidebar adicional con countdown de bills 0–7 / 8–14 / 15–30 días. Mini-versión `compact` insertada en el home de finanzas.

## Cambios de schema

Ninguno. Solo lectura sobre `RecurringBill` y `FinancialAccount` ya existentes.

## Archivos creados

- `code/lib/finance/cashflow.ts` — `projectCashFlow()`, `getLiquidBalance()`, `getUpcomingOccurrences()`. Reusa `expandBillToOccurrences` de `lib/finance/bills.ts` (A1).
- `code/app/api/finance/cashflow/route.ts` — `GET ?from=&to=` con `auth()` y validación de fechas.
- `code/components/finance/calendar/FinanceCalendar.tsx` — client component con grid mensual, fetch al cambiar mes, prop `compact` para mini-vista.
- `code/components/finance/calendar/DayDetailDrawer.tsx` — `Sheet` (shadcn) con detalle de día, ingresos/egresos/proyectado y bills.
- `code/components/finance/calendar/UpcomingBillsList.tsx` — sidebar con buckets 7/14/30 días y totales (in/out/neto).
- `code/app/dashboard/finance/calendar/page.tsx` — server component que monta el calendario + sidebar.
- `docs/2026-05-03-fase-A2-cashflow-calendar.md` — este reporte.

## Archivos modificados

- `code/components/finance/FinanceModeTabs.tsx` — tab "Calendario" añadido como primer item, antes de "Transacciones".
- `code/app/dashboard/finance/page.tsx` — mini-calendar (`compact`) insertado entre los widgets superiores y la lista de transacciones; solo se muestra si el usuario tiene ≥1 bill activo.
- `docs/2026-05-03-plan-mejoras-multimodulo.md` — checkboxes de A2 marcados, contador `Estado: 2/14`.

## Verificación

- [x] `npm run build` ✅ (incluye ruta `/dashboard/finance/calendar`)
- [x] `npx tsc --noEmit` ✅
- [x] `npm run lint` ✅ — A2 no introduce errores nuevos. Los 20 problemas reportados son preexistentes en main (mismos archivos: `WorkoutForm`, `RunningForm`, `MealForm`, etc.); ningún archivo de A2 aparece en la lista.
- [x] Cambio de mes dispara fetch al API: `useEffect` con dep `currentMonth` → `fetch(/api/finance/cashflow?from=&to=)` con `cache: "no-store"`.
- [x] Balance proyectado: en `projectCashFlow`, days < hoy se quedan en `startBalance` (movimientos pasados ya están en el balance actual); days ≥ hoy acumulan `runningBalance + expectedIn − expectedOut`. Coincide con `balance_hoy − Σ(bills) + Σ(incomes)`.
- [x] Dark mode: todas las celdas usan pares `bg-X / dark:bg-X-900/20` y `text-X / dark:text-X-300`.

### Pendiente smoke test manual (UI)

Cuando levantes `npm run dev`, validar:

1. `/dashboard/finance/calendar` carga sin errores de hidratación
2. Cambio de mes refresca números (UI muestra "actualizando…" durante fetch)
3. Click en día con bills abre drawer y agrupa correctamente in/out
4. Sidebar UpcomingBillsList muestra los 3 buckets (0-7 / 8-14 / 15-30)
5. Mini-calendar en `/dashboard/finance` aparece solo cuando hay bills

## Decisiones / trade-offs

1. **Transacciones reales no se cuentan en `projectedBalance`**. Razón: ya están reflejadas en `FinancialAccount.balance` (que es el `startBalance`). Si las contara también, las duplicaría. Por eso el calendario es puramente *forward-looking* desde hoy. Para días pasados el `projectedBalance` se mantiene en `startBalance` (interpretación: "no proyectamos hacia atrás").
2. **`getLiquidBalance` excluye `CreditCard`**. Solo suma `FinancialAccount.balance` activas. Las tarjetas son deuda y se tratan aparte. Esto preserva la semántica del cálculo de Safe-to-Spend que vendrá en A3.
3. **Drawer con shadcn `Sheet`** en lugar de fork del `CalendarDetailView`. Razón: `CalendarDetailView` es un layout grid+sidebar; el patrón natural para "detalle modal" en este repo es `Sheet` (ya usado en `MobileDrawer.tsx`). Se cumple el espíritu de "patrón de drawer" sin acoplar al layout familiar.
4. **Mini-calendar condicionado a `billCount > 0`**. Si el usuario aún no creó ningún bill, no tiene sentido mostrar un calendario vacío en home. El tab "Calendario" sí siempre está visible para que pueda crear bills desde ahí.
5. **`@radix-ui/react-alert-dialog` no estaba en `node_modules` local** al iniciar la fase. Estaba en `package.json` (introducido por commit `42753fc` previo) pero faltaba `npm install`. Se corrió `npm install` para destrabar el build; no es un cambio de A2.

## Próximos pasos

A2 desbloquea:

- **A3 — Safe-to-Spend hoy** (Máximo valor, riesgo bajo). Reusa `getLiquidBalance` y `projectCashFlow` ya implementados.
- **A5 — Installments** (depende de A2 + A3).

Recomendación: seguir con **A3** porque el efecto compuesto (calendario + safe-to-spend) entrega ~60% del valor del Sprint 2 según la tabla del plan, y el código de A3 es muy reducido (un cálculo + una card + una API).
