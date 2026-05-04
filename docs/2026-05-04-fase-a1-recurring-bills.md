# Fase A1 — Bills recurrentes (modelo + CRUD)

**Fecha:** 2026-05-04
**Branch:** `feature/finance-a1-recurring-bills`
**Track:** A — Finance (Neko Money)

## Resumen

Cimiento de datos para el track Finance del plan multi-módulo. Modelo de bills
recurrentes con frecuencias configurables (DAILY → YEARLY), kinds tipados,
soft-delete, asociación opcional a cuenta/tarjeta/categoría y soporte para
ingresos recurrentes vía flag `isIncome`. CRUD completo en
`/dashboard/finance/bills` con cálculo de próxima fecha de cobro y expansión
de ocurrencias para A2.

## Cambios de schema

- Migration: `20260504043747_add_recurring_bills`
- Enums añadidos:
  - `RecurrenceFrequency` (DAILY, WEEKLY, BIWEEKLY, MONTHLY, BIMONTHLY, QUARTERLY, YEARLY)
  - `BillKind` (SUBSCRIPTION, UTILITY, RENT, INSURANCE, LOAN, MEMBERSHIP, OTHER)
- Tabla `recurring_bills` con 24 columnas, soft-delete (`deletedAt`).
- Indexes: `userId+isActive`, `userId+dayOfMonth`, `fromAccountId`, `creditCardId`, `categoryId`.
- Relaciones: `User`, `FinancialAccount`, `CreditCard`, `CatalogItem`.

## Archivos creados

- `code/prisma/migrations/20260504043747_add_recurring_bills/migration.sql`
- `code/lib/validations/bill.ts` (Zod schema + cross-field refinements)
- `code/lib/finance/bills.ts` (`getNextDueDate`, `expandBillToOccurrences`, `listActiveBills`)
- `code/app/dashboard/finance/bills/page.tsx` (lista)
- `code/app/dashboard/finance/bills/new/page.tsx` (creación)
- `code/app/dashboard/finance/bills/[id]/page.tsx` (edición)
- `code/app/dashboard/finance/bills/actions.ts` (createBill, updateBill, deleteBill, toggleBillActive)
- `code/components/finance/bills/BillForm.tsx`
- `code/components/finance/bills/BillList.tsx`
- `code/components/finance/bills/BillRow.tsx`

## Archivos modificados

- `code/prisma/schema.prisma` — relaciones en User, FinancialAccount, CreditCard, CatalogItem + modelo RecurringBill
- `code/components/finance/FinanceModeTabs.tsx` — añadido tab "Bills" con `billCount`
- `code/lib/audit/logger.ts` — añadidas acciones `BILL_CREATED`, `BILL_UPDATED`, `BILL_DELETED`

## Verificación

- [x] `npx prisma migrate deploy` aplica sin drift (22 migrations totales)
- [x] `npx prisma generate` regenera client sin errores
- [x] `npm run build` pasa con `/dashboard/finance/bills` + `/[id]` + `/new` registradas
- [x] `npx tsc --noEmit` en verde
- [x] `npm run lint` no introduce errores nuevos (los 11 errores existentes en `main` son pre-A1, deuda independiente)
- [x] Test funcional `getNextDueDate`:
  - Bill mensual día 5, hoy = 4 may → `2026-05-05` (próximo en el mismo mes)
  - Bill mensual día 5, hoy = 6 may → `2026-06-05` (próximo mes)
  - Bill semanal lunes, hoy = miércoles → siguiente lunes
  - Bill anual 15-mar, hoy = mayo → 15-mar del año siguiente
  - `expandBillToOccurrences` para mensual día 5 sobre may-aug retorna 4 fechas correctas
- [x] Soft delete (`deleteBill`): marca `deletedAt` + `isActive=false`. `listActiveBills` filtra `deletedAt: null`, conserva fila para historial.

## Decisiones / trade-offs

- **Verificación del plan corregida.** El plan original decía
  "Bill mensual día 5 con hoy=4 may → 'Próximo: 5 jun'". La interpretación
  obvia (y la implementada) es 5 may: cuando el día 5 aún no llega en el mes
  actual, ese es el próximo. El "5 jun" sólo aplica si ya pasó el día 5 en
  mayo (o si el bill ya fue cargado este mes vía `lastChargedAt`). Asumo
  typo en el plan y dejo la lógica como está.
- **Seeds de categorías de bills omitidas.** `BillKind` ya provee la
  clasificación primaria (SUBSCRIPTION, UTILITY, RENT, ...), y `categoryId`
  es opcional, apuntando al árbol existente `transaction_category` (que ya
  cubre Vivienda > Renta/Servicios, Entretenimiento, Salud). Crear seeds
  específicos sería deuda no necesaria. Si en A2 (Cash Flow Calendar) o A4
  (Card Optimizer) se necesita reporting cruzado bill ↔ transacción por
  categorías propias, se reabre.
- **Funding source con tres estados** ("Sin asociar" / "Cuenta" / "Tarjeta")
  en lugar de los dos del TransactionForm: bills pueden registrarse
  abstractos (renta pagada en efectivo, ingreso por consultoría) sin estar
  ligados a una fuente de fondos concreta. La cuenta/tarjeta se usa como
  pista para el cron de B2 (auto-cargo) y para el calendar A2.
- **`prisma migrate dev` no soporta entornos no interactivos.** Tuve que
  generar la migration vía `prisma migrate diff --script` y aplicarla con
  `migrate deploy`. Misma SQL, mismo resultado, sólo es la herramienta la
  que cambia.
- **Drift histórico resuelto.** Antes de A1, la DB local tenía aplicada la
  migration `20260421153851_mobile_sync_setup` (de
  `feature/mobile-backend-sync`) que aún no estaba en `main`. Para
  desbloquear A1 limpiamente, se mergeó el PR #26 (commit `ade62eb`) y
  luego se rebaseó esta rama. El working tree ahora alinea schema,
  migrations y DB.

## Próximos pasos

- **A2 — Cash Flow Calendar:** consume `expandBillToOccurrences` para
  proyectar cobros mes a mes. Reusa `FamilyCalendar.tsx`.
- **B1 — Notifications genérico:** prerequisito para el `reminderDaysBefore`
  de los bills (cron en B2 dispara la notificación N días antes).
- **A3 — Safe-to-Spend:** considera bills proyectados pendientes en el
  cálculo de saldo disponible.
