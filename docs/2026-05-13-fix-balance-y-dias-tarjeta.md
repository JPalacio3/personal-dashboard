# Fix Balance multi-divisa y Cálculo de días para pagar tarjeta

**Fecha:** 2026-05-13
**Branch:** `fix/finance-balance-and-card-days`
**Módulos:** Finanzas → Cuentas, Finanzas → Tarjetas

---

## Bug 1: Balance Total no convertía USD a MXN

### Síntoma
El total mostrado en "Balance Total" (módulo de cuentas y dashboard principal de Finanzas) sumaba los saldos directamente sin importar la divisa. Una cuenta con `$100 USD` se contabilizaba como `$100 MXN`.

### Causa
Tres lugares hacían `accounts.reduce((sum, acc) => sum + acc.balance, 0)` ignorando `acc.currency`:

- `code/lib/finance/account-utils.ts:26` (`calculateTotalBalance`)
- `code/app/dashboard/finance/page.tsx:47` (inline)
- `code/components/finance/accounts/FinancialAccountList.tsx:34` (cliente)

Además `code/lib/finance/cashflow.ts:54` (`getLiquidBalance`) usaba `aggregate({_sum: { balance: true }})` sin diferenciar moneda, así que el `projectedBalance` del calendario tampoco era coherente.

### Fix
- `calculateTotalBalance` ahora agrupa por `currency`, llama UNA sola vez a `getUSDtoMXNRate()` (ya cacheado 1h en `exchange-rate.ts`) y retorna un desglose completo:
  ```ts
  { total, totalMXN, totalUSD, totalUSDConverted, exchangeRate, accountCount, currency: "MXN", unknownCurrencies }
  ```
- Helper puro adicional `summarizeBalances(rows)` para reutilizar la conversión sin volver a leer Prisma.
- `getLiquidBalance` ahora delega en `summarizeBalances` para que `projectCashFlow`, `computeSafeToSpend` y el calendario sean coherentes con la card de balance.
- Nuevo componente compartido `AccountBalanceSummary` (variants `compact` y `hero`) renderiza el total grande + desglose por divisa + tipo de cambio. Se usa en:
  - `/dashboard/finance` (variant `compact`)
  - `/dashboard/finance/accounts` (variant `hero`)
- Si aparece una currency desconocida (≠ MXN/USD), se excluye del total y se muestra una advertencia amarilla en la card.

### Verificación
- `npx tsc --noEmit` y `npm run lint` sin errores.
- `npm run build` exitoso.
- Verificación manual en browser pendiente: crear cuenta USD y MXN, confirmar que el total convierte y que el desglose se muestra correctamente.

---

## Bug 2: `calculateDaysToPayment` daba resultados incorrectos

### Síntoma
El widget "Mejores Tarjetas para Comprar Hoy" mostraba días erróneos para pagar la tarjeta a partir de hoy, especialmente cuando las fechas de corte/pago caían en otro mes.

### Causa
`calculateDaysToPayment` (`code/lib/finance/card-utils.ts:34-64`) asumía que el pago siempre ocurre en el mes SIGUIENTE al corte, lo cual sólo es cierto cuando `paymentDay <= cutoffDay`. Para configuraciones donde `paymentDay > cutoffDay` (corte 5, pago 25 del MISMO mes — muy común en bancos mexicanos), el cálculo se iba un mes entero por encima.

Ejemplos verificados:
| Hoy | Corte | Pago | Función vieja | Real |
|---|---|---|---|---|
| 3 may | 5 | 25 | ~53d (25 jun) | 22d (25 may) |
| 10 may | 5 | 25 | ~76d (25 jul) | 46d (25 jun) |
| 25 may | 5 | 10 | ~46d (10 jul) | 16d (10 jun) |

Adicionalmente:
- `isAfterCutoff` no consideraba el corte del mes ANTERIOR. Si hoy era el día 1 del mes y el cutoff era el día 31, decía `false` (porque el corte de este mes — clampado al último día — todavía no había pasado), aunque el cutoff del mes anterior ya hubiera pasado el día anterior.

### Fix
Nueva lógica documentada en `card-utils.ts`:

1. **Próximo corte** = primer `cutoffDay >= hoy` (este mes si `hoy.día <= cutoffDay`, sino el siguiente). Con clampeo al último día del mes si `cutoffDay > daysInMonth` (corte 30 en feb → 28/29).
2. **Fecha de pago** del ciclo que cierra en ese corte:
   - Si `paymentDay > cutoffDay` → pago en el mismo mes que el corte.
   - Si `paymentDay <= cutoffDay` → pago en el mes siguiente al corte.
3. `daysToPayment = differenceInCalendarDays(pago, hoy)`.

Se introdujo helper privado `clampDayToMonth(year, month, day)` y todo el cálculo de fechas usa `date-fns` (`addMonths`, `differenceInCalendarDays`, `startOfDay`) en lugar de aritmética manual con `getMonth()`.

`isAfterCutoff` ahora calcula el "último corte" (que puede ser del mes anterior) y aplica la ventana de 20 días sobre esa fecha, así que el badge verde se mantiene correcto en cruces de mes.

### Verificación
- Script `code/scripts/verify-card-days.ts` con **16 casos** que cubren:
  - `paymentDay > cutoffDay` y `paymentDay < cutoffDay`
  - El día exacto del corte
  - Cruce de año (28 dic → enero siguiente)
  - Febrero no bisiesto con corte 30 (clampeo)
  - Enero con corte 31 (clampeo al pasar a febrero)

  Resultado: **16/16 passed**.

  Ejecutar con: `npx ts-node --transpile-only -O '{"module":"commonjs","moduleResolution":"node"}' scripts/verify-card-days.ts`

---

## Archivos modificados

```
code/lib/finance/card-utils.ts                          (fix lógica fechas)
code/lib/finance/account-utils.ts                       (conversión + desglose)
code/lib/finance/cashflow.ts                            (getLiquidBalance currency-aware)
code/app/dashboard/finance/page.tsx                     (usa balance breakdown)
code/app/dashboard/finance/accounts/page.tsx            (pasa balance al list)
code/components/finance/accounts/FinancialAccountList.tsx (delega a AccountBalanceSummary)
code/components/finance/accounts/AccountBalanceSummary.tsx (NUEVO)
code/scripts/verify-card-days.ts                        (NUEVO — sanity check)
```

## Notas para próximas iteraciones

- Si se necesitan más divisas (EUR, BTC, etc.), extender `summarizeBalances` para mapear cualquier currency a MXN — el shape de retorno ya tiene `unknownCurrencies` que sería el siguiente paso natural a soportar.
- El `EXCHANGE_RATE_API_KEY` no es obligatorio (existe fallback a la API pública y a un rate hardcoded de 17.5), pero recomiendo configurarlo en `.env.production` para evitar el rate limit del endpoint público.
