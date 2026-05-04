# Fase A5 — Installments / Deudas a plazos

**Fecha:** 2026-05-04
**Branch:** feature/finance-a5-installments
**Track:** Finance (Track A — inspiración Neko Money)

## Resumen

Tracking de deudas a plazos (MSI de tarjeta, BNPL y préstamos personales) integrado al
calendar de cash flow y al cálculo de safe-to-spend. El usuario puede registrar el plan
(principal, mensualidades totales, pago mensual, día de cobro), ver progreso visual y
marcar pagos uno por uno; las mensualidades pendientes se proyectan automáticamente como
egresos en el calendar y reducen el daily allowance de safe-to-spend.

## Cambios de schema

- Migration `20260504134604_add_installments`
- Enum nuevo: `InstallmentKind { CC_MSI, PERSONAL_LOAN, BNPL }`
- Modelo nuevo: `InstallmentDebt`
  - Campos: `id, userId, name, kind, principal, currency @default("MXN"), installmentAmount, totalInstallments, paidInstallments @default(0), startDate, paymentDay, creditCardId?, fromAccountId?, interestRate @default(0), notes?, isActive, timestamps, deletedAt`
  - Indexes: `@@index([userId, isActive])`, `@@index([userId, paymentDay])`, `@@index([creditCardId])`, `@@index([fromAccountId])`
  - Relations: `User.installmentDebts`, `CreditCard.installmentDebts`, `FinancialAccount.installmentDebts`
- `AuditAction` extendido: `INSTALLMENT_CREATED`, `INSTALLMENT_UPDATED`, `INSTALLMENT_DELETED`, `INSTALLMENT_PAID`

## Archivos creados

- `code/lib/finance/installments.ts` — `getRemainingBalance`, `getPaidAmount`, `getInstallmentDate`, `expandInstallmentsToOccurrences`, `getNextInstallmentDate`, `listActiveInstallments`
- `code/lib/validations/installment.ts` — schema Zod con refinements (paid ≤ total, MSI requires CC, mutex source)
- `code/app/dashboard/finance/debts/page.tsx` — listado con totalRemaining
- `code/app/dashboard/finance/debts/new/page.tsx`
- `code/app/dashboard/finance/debts/[id]/page.tsx`
- `code/app/dashboard/finance/debts/actions.ts` — `create/update/delete/markPaid/toggleActive` + `requireAuth` + `createAuditLog` + `revalidatePath`
- `code/components/finance/debts/InstallmentForm.tsx` — form con sugerencia automática `principal/totalInstallments`, MSI fuerza tarjeta, FAB violeta
- `code/components/finance/debts/InstallmentList.tsx` — fila con badges, progress bar, CTA "marcar pago", soft-delete con confirmación
- `code/components/finance/debts/InstallmentProgressBar.tsx` — barra reusable con steps de color (violeta/esmeralda)
- `code/prisma/migrations/20260504134604_add_installments/migration.sql`

## Archivos modificados

- `code/prisma/schema.prisma` — relación `installmentDebts` en `User`, `FinancialAccount`, `CreditCard`; modelo + enum nuevos.
- `code/lib/audit/logger.ts` — 4 acciones nuevas en `AuditAction`.
- `code/lib/finance/cashflow.ts` — nuevo type `InstallmentOccurrence`, `CashflowProjection.installmentOccurrences`, expansión de installments dentro de `projectCashFlow`, suma a `expectedOut` por día.
- `code/lib/finance/safe-to-spend.ts` — sin cambios de código (auto-integra: ya consume `expectedOut` de la proyección).
- `code/components/finance/calendar/DayDetailDrawer.tsx` — sección "Mensualidades" con `InstallmentSection`, prop `installments` opcional.
- `code/components/finance/calendar/FinanceCalendar.tsx` — `installmentsByDay` map y prop pasada al drawer.
- `code/components/finance/FinanceModeTabs.tsx` — tab "Deudas" con icon `BanknotesIcon` y prop `installmentCount`.

## Verificación

- [x] Migration corre limpio en local (`prisma migrate dev`, DB en sync)
- [x] `getInstallmentDate({startDate: 2026-05-04, paymentDay: 5}, 1)` = `2026-05-05`; instalment 12 = `2027-04-05`
- [x] `expandInstallmentsToOccurrences` con `paidInstallments=3, total=12` empieza desde el 4° pago
- [x] `getRemainingBalance` retorna `(total - paid) * installmentAmount` correctamente
- [x] Cashflow projection incluye installments en `expectedOut` y los expone en `installmentOccurrences[]`
- [x] Safe-to-spend baja apropiadamente porque `upcomingBillsTotal` ahora suma installments (vía `expectedOut`)
- [x] `markInstallmentPaid` incrementa `paidInstallments` y desactiva al llegar a total
- [x] DayDetailDrawer muestra sección "Mensualidades" con badge `n/total` cuando hay installments del día
- [x] FinanceModeTabs renderiza tab "Deudas" con count
- [x] `npm run build` verde
- [x] `npx tsc --noEmit` verde
- [x] `npm run lint` no introduce nuevos errores (los 13 errores restantes son pre-existentes de regla `react-hooks/set-state-in-effect`, planeada limpieza en branch separado)

## Decisiones / trade-offs

- **MSI requiere tarjeta** (validación Zod `kind === "CC_MSI" → creditCardId`). El formulario fuerza el toggle a "Tarjeta" cuando se selecciona MSI. Mantiene la integridad semántica: una compra a meses sin intereses siempre vive en una CC.
- **Soft delete** con `isActive: false + deletedAt` para conservar historial; auto-desactivación cuando `paidInstallments == totalInstallments`.
- **Pago mensual sugerido** = `principal / totalInstallments` (botón explícito, no override silencioso). Permite al usuario ajustar si su contrato cobra montos diferentes (ej. interés capitalizado).
- **Installments suman a `expectedOut` en cashflow** en lugar de crear un canal separado. Decisión: safe-to-spend ya consume `expectedOut`; agregar un campo separado obligaría a modificar A3, expandiendo el blast radius. El drawer sí los renderiza en una sección dedicada con paleta violeta para diferenciarlos visualmente de bills.
- **Tasa de interés capturada pero no aplicada todavía** al cálculo de pago. Para A5 es solo informativa (display). Si en el futuro se quiere amortización con interés (estilo simulación CC en A4), se puede agregar `simulateInstallmentSchedule(installment)` como helper sin tocar schema.

## Próximos pasos

- Branch `chore/fix-set-state-in-effect` para resolver los 13 errores + 7 warnings pre-existentes (regla nueva de Next 16).
- Continuar plan multi-módulo: B1 (Notifications genérico), C1/C3 (Gym), o D1/D2 (Nutrition) — cualquiera sin dependencias bloqueantes después de la cadena Finance A1→A5.
