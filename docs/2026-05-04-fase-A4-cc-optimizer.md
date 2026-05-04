# Fase A4 — Credit Card Payment Optimizer

**Fecha:** 2026-05-04
**Branch:** `feature/finance-a4-cc-optimizer`
**Track:** Finance (inspiración Neko Money)
**Plan:** `docs/2026-05-03-plan-mejoras-multimodulo.md`

## Resumen

Por cada tarjeta de crédito: muestra utilization % (verde <30%, ámbar <70%, rojo ≥70%), monto exacto a pagar antes del próximo paymentDay para no generar intereses, countdown de días, y proyección a 12 meses de los intereses que generaría si solo abonas el pago mínimo. Vista compacta (top 3 más urgentes) en `/dashboard/finance/cards` y vista completa con tabla comparativa en `/dashboard/finance/cards/organizer`. Tres campos opcionales en CreditCard (`minimumPaymentRate`, `lastStatementBalance`, `lastStatementDate`) que el usuario puede llenar para precisión, con defaults razonables si no los provee.

## Cambios de schema

- Migration `20260504130617_add_cc_payment_optimizer_fields`:
  - `CreditCard.minimumPaymentRate Float @default(0.05)` — fracción del saldo (5% típico en MX)
  - `CreditCard.lastStatementBalance Float?` — saldo del último corte (para precisión del "no-interest payment")
  - `CreditCard.lastStatementDate DateTime?` — fecha del último corte
- SQL: 3 `ALTER TABLE ... ADD COLUMN`. Sin breaking changes, todas opcionales/con default.

## Archivos creados

- `code/lib/finance/cc-optimizer.ts` — `getUtilization`, `getNextPaymentDate`, `computeNoInterestPayment`, `simulateMinimumPaymentInterest`. Tipos `UtilizationInfo`, `NoInterestPayment`, `MinimumPaymentSimulation`.
- `code/components/finance/cards/PaymentOptimizerCard.tsx` — server component por tarjeta. Border-left coloreado, barra de utilization, bloque "Para no generar intereses" con countdown ("hoy" / "mañana" / "en N días"), trap line de intereses si solo pagas mínimo, botones "Pagar ahora" + "Editar".
- `code/components/finance/cards/CreditCardOrganizer.tsx` — grid responsivo. Sort por urgencia (menos días hasta payment → mayor utilización). Prop `compact` para limitar a 3.
- `code/app/dashboard/finance/cards/organizer/page.tsx` — página completa con grid + tabla de simulación de mínimo (saldo inicial, CAT, % mínimo, intereses 12 m, saldo final, meses a $0).
- `code/prisma/migrations/20260504130617_add_cc_payment_optimizer_fields/migration.sql`
- `docs/2026-05-04-fase-A4-cc-optimizer.md` — este reporte.

## Archivos modificados

- `code/prisma/schema.prisma` — 3 campos en `CreditCard`.
- `code/app/dashboard/finance/cards/page.tsx` — sección "Optimizer de pagos" (CreditCardOrganizer compact) entre Top3CardsWidget y CreditCardList, con link a la página completa.
- `code/components/finance/cards/CreditCardForm.tsx` — `<details>` colapsable "Optimizer (opcional)" con los 3 campos. Default `minimumPaymentRate = 5%` en el input.
- `code/app/dashboard/finance/cards/actions.ts` — create/update parsean los 3 nuevos campos del FormData; spread condicional para `minimumPaymentRate` (preserva default si no enviado).
- `code/lib/validations/finance.ts` — `CreditCardSchema` extendido con los 3 campos opcionales (Zod).
- `code/lib/finance/card-utils.ts` — `CardRecommendation` extendida con `utilizationRatio` y `utilizationLevel`; `getTop3CardsForPurchase` los calcula via `getUtilization`.
- `docs/2026-05-03-plan-mejoras-multimodulo.md` — checkboxes A4 marcados, contador `Estado: 4/14`.

## Verificación

- [x] `npx prisma migrate dev --name add_cc_payment_optimizer_fields` ✅ aplicada limpio
- [x] `npm run build` ✅ (incluye `/dashboard/finance/cards/organizer`)
- [x] `npx tsc --noEmit` ✅
- [x] `npm run lint` ✅ — A4 no introduce errores nuevos (mismos 20 preexistentes en main)
- [x] Caso del plan: `getNextPaymentDate(5, 2026-05-04)` → `2026-05-05`; `daysUntilPayment = 1`; sin `lastStatementBalance` el `amount = currentBalance = 15000`; `source = "estimated"` ✅
- [x] Util ≥ 70%: `getUtilization(35001, 50000)` → ratio 0.7 → level `"danger"` → barra `bg-rose-500` ✅
- [x] Simulación de mínimo: cada mes `interest = balance × annualInterestRate/100/12`; pagando solo `minimumPaymentRate` (default 5%) el balance disminuye lentamente y los intereses se acumulan; tabla muestra `totalInterest` y `monthsToZero` (null si no llega en 12) ✅

### Pendiente smoke test manual (UI)

1. `/dashboard/finance/cards` con ≥1 tarjeta → ver sección "Optimizer de pagos" (top 3) + link a /organizer
2. `/dashboard/finance/cards/organizer` → grid completo + tabla de simulación
3. Crear tarjeta nueva → expandir "Optimizer (opcional)" en el form, llenar `lastStatementBalance` → la card del organizer debe mostrar "Paga $X" (source = "statement", sin warning amarillo)
4. Editar tarjeta y borrar `lastStatementBalance` → debe regresar a estado "estimated" con warning sutil
5. Verificar dark mode en organizer + tabla
6. Tarjeta con util ≥ 70% → barra roja + ícono de warning
7. Botón "Pagar ahora" → navega a `/dashboard/finance/new?creditCardId=X&type=payment` (UI de transacción nueva)

## Decisiones / trade-offs

1. **`minimumPaymentRate` como Float (0.05) en vez de porcentaje (5).** Razón: las matemáticas usan la fracción directamente (`balance * minimumPaymentRate`), evita conversiones repetidas. La UI muestra como % al usuario.
2. **`getNextPaymentDate` independiente del cutoff.** El plan ejemplifica el countdown como "días al próximo paymentDay" sin condicionar al cutoff. La función `calculateDaysToPayment` existente en `card-utils.ts` usa cutoff (para el widget Top 3 de "cuándo conviene comprar"); A4 usa una función nueva más simple para "cuándo debes pagar".
3. **`source: "statement" | "estimated"`** transparenta al usuario si el monto a pagar viene de un dato real (lastStatementBalance) o de una estimación (currentBalance). Sin lastStatementBalance, el currentBalance puede sobreestimar (incluye compras post-corte que en realidad caen en el siguiente ciclo).
4. **Simulación de intereses cap a 12 meses.** Suficiente para mostrar el "trap" del mínimo. Si el usuario nunca llega a $0 en 12 meses, `monthsToZero = null` y la tabla muestra "+12".
5. **Manejo del minimumPayment cuando el balance es muy chico:** `payment = min(grossBalance, max(rawMinimum, ...))`. Evita que el balance se vuelva negativo en el último mes.
6. **CreditCardOrganizer es server component** porque toda la matemática se calcula sincrónicamente sin estado interactivo. El usuario puede cambiar tarjetas en `/dashboard/finance/cards/organizer` sin re-fetch (revalidación viene por `revalidatePath` en card actions).
7. **Sección Optimizer en CreditCardForm es `<details>` nativo** (no shadcn collapsible) para reducir dependencias y mantener el form simple. Default abierto: no — los campos son opcionales y avanzados.
8. **`spread` condicional para `minimumPaymentRate`** en actions: si el usuario borra el campo, no queremos sobrescribir con `undefined` y perder el default existente. Si lo provee, sí actualizar.

## Próximos pasos

A4 cierra el track Finance "core" (A1-A4). Queda:

- **A5 — Installments / Deudas a plazos** (depende de A2 + A3, ambas hechas). Cierra Track A.
- **B1 — Notifications genérico** (sin dependencias). Estructural para B2 + alerts de safe-to-spend / payment due.
- **C1 — 1RM + advanced PRs** (Gym, sin dependencias).
- **D1 — Water + Body Measurements** (Nutrition, sin dependencias).

Recomendación: **A5** para cerrar Finance completo, o saltar a **C1/D1** si quieres diversificar tracks. **B1** es alto valor estructural pero requiere infrastructure work (RESEND, cron); déjalo para cuando los tracks A/C/D estén maduros y necesiten reminders reales.
