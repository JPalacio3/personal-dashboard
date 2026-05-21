# SPEC — Credit Card Optimizer (lógica portada al cliente)

> Especificación de las funciones puras de `code/lib/finance/cc-optimizer.ts`.
> El cliente mobile **portea esta lógica** (no es un endpoint REST): todos los
> cálculos corren localmente sobre los datos de la tarjeta ya sincronizados.
> No depende del backend ni de endpoints desplegados.
>
> **Última actualización:** 2026-05-15
> **Fuente de verdad:** `code/lib/finance/cc-optimizer.ts`

---

## 0. Entrada común — `CardForOptimizer`

Todas las funciones operan sobre este shape:

```ts
{
  id: string
  name: string
  color: string | null
  creditLimit: number
  currentBalance: number
  annualInterestRate: number     // porcentaje anual (ej. 36 = 36 %), NO decimal
  cutoffDay: number              // 1-31
  paymentDay: number             // 1-31
  minimumPaymentRate: number     // decimal (ej. 0.05 = 5 %)
  lastStatementBalance: number | null
  lastStatementDate: Date | null
}
```

⚠️ Convenciones de unidades — fácil de equivocar al portar:
- `annualInterestRate` es **porcentaje** → hay que dividir entre 100.
- `minimumPaymentRate` es **decimal** → se usa directo, sin dividir.

---

## 1. `getUtilization(currentBalance, creditLimit)`

Ratio de utilización del crédito y su nivel.

```ts
ratio = creditLimit > 0 ? currentBalance / creditLimit : 0
availableCredit = max(0, creditLimit - currentBalance)
level = ratio >= 0.7 ? "danger"
      : ratio >= 0.3 ? "warning"
      : "healthy"
```

**Salida `UtilizationInfo`:** `{ ratio, level, availableCredit }`

- `ratio` puede exceder `1` si la tarjeta está sobregirada.
- `creditLimit = 0` → `ratio = 0` (evita división por cero).
- Umbrales: `<0.3` healthy · `0.3–0.7` warning · `>=0.7` danger.

---

## 2. `getNextPaymentDate(paymentDay, today)`

Próxima fecha de `paymentDay` **en o después de hoy**. Dependencia de las funciones
3 y de cualquier cuenta regresiva "pagá antes del DD/MM".

```ts
start = startOfDay(today)
candidateDay = min(paymentDay, getDaysInMonth(start))   // clamp al último día del mes
if (start.getDate() <= candidateDay)
    return new Date(añoActual, mesActual, candidateDay)
next = addMonths(start, 1)
nextDay = min(paymentDay, getDaysInMonth(next))          // clamp también el mes siguiente
return new Date(añoSiguiente, mesSiguiente, nextDay)
```

- Si hoy **es** el `paymentDay` → devuelve hoy mismo (`<=`, no `<`).
- Clamp del día al último del mes: `paymentDay = 31` en abril → 30; en febrero → 28/29.
  El clamp se evalúa de forma independiente para el mes actual y el siguiente.
- **Nunca devuelve una fecha pasada.**

---

## 3. `computeNoInterestPayment(card, today)`

Monto a pagar antes del próximo `paymentDay` para no generar intereses.

```ts
start            = startOfDay(today)
paymentDate      = getNextPaymentDate(card.paymentDay, start)
daysUntilPayment = differenceInCalendarDays(paymentDate, start)
useStatement     = card.lastStatementBalance != null && card.lastStatementBalance > 0

amount = useStatement ? card.lastStatementBalance : card.currentBalance
source = useStatement ? "statement" : "estimated"
isOverdue = daysUntilPayment < 0
```

**Salida `NoInterestPayment`:** `{ amount, source, paymentDate, daysUntilPayment, isOverdue }`

- `amount` usa `lastStatementBalance` **solo si** es `!= null` **y `> 0`**; en cualquier
  otro caso (null, 0, negativo) → fallback a `currentBalance`.
- `source`: `"statement"` (balance real del corte) o `"estimated"` (fallback).
- `daysUntilPayment` usa **días de calendario** (`differenceInCalendarDays`). Si hoy es
  el día de pago → `0`.
- `isOverdue` es defensivo: dado que `getNextPaymentDate` nunca devuelve fecha pasada,
  `daysUntilPayment` nunca es negativo → `isOverdue` siempre es `false` en la práctica.
  Replicarlo igual, pero no esperar que se dispare.

---

## 4. `simulateMinimumPaymentInterest(card, monthsAhead = 12)`

**Esta es la simulación a 12 meses (`simulate12Months` en el cliente).**
Proyecta saldo + interés cuando se paga solo el mínimo cada mes.

### Setup

```ts
monthlyRate     = card.annualInterestRate / 100 / 12   // tasa nominal simple, SIN tasa efectiva
startingBalance = card.lastStatementBalance ?? card.currentBalance
```

⚠️ `startingBalance` usa `??` → un `lastStatementBalance` de `0` SÍ se respeta como
válido. (Distinto de `computeNoInterestPayment`, que exige `> 0`.)

### Iteración (por cada mes `m` de `0` a `monthsAhead-1`)

```ts
if (balance <= 0) break                       // corta — NO rellena con ceros

interest     = balance * monthlyRate          // 1. interés ANTES del pago
grossBalance = balance + interest             // 2. capitaliza
rawMinimum   = balance * card.minimumPaymentRate
payment      = min(grossBalance, max(rawMinimum, interest > 0 ? 0 : grossBalance))
endBalance   = max(0, grossBalance - payment) // 3. resta el pago
cumulative  += interest

// fila MinimumPaymentMonth:
{ month: m, startBalance: balance, interest, payment, endBalance, cumulativeInterest: cumulative }

if (endBalance === 0 && monthsToZero == null) monthsToZero = m + 1
balance = endBalance
```

### Reglas clave

1. **Interés anterior al pago.** Se capitaliza (`grossBalance = balance + interest`)
   y recién después se resta `payment`.
2. **Tasa mensual = `annualInterestRate / 100 / 12`** — nominal simple. NO hay
   conversión a tasa efectiva.
3. **Fórmula del pago:** caso normal (`interest > 0`) → `payment = min(grossBalance, rawMinimum)`.
   La rama `interest > 0 ? 0 : grossBalance` solo cubre tasa 0 %, donde fuerza a
   liquidar todo el saldo.
4. **Saldo llega a 0 antes del mes 12 → la lista se CORTA** (`break`). NO se rellena
   con filas de ceros. Si liquida en el mes 5, `months` tiene 6 elementos (índices 0-5).
5. Si el mínimo no cubre el interés, `endBalance > startBalance` — la fila igual se
   registra para que el usuario vea la trampa.

### Salida — `MinimumPaymentSimulation`

```ts
{
  months: MinimumPaymentMonth[]   // 1..monthsAhead filas (menos si liquida antes)
  totalInterest: number           // = cumulative final (suma de todos los `interest`)
  monthsToZero: number | null     // mes en que endBalance llega a 0 (m+1), o null si no liquida
}
```

### `MinimumPaymentMonth` (cada fila del detalle de 12 meses)

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `month` | number | 0-indexed (0 = mes actual) |
| `startBalance` | number | Saldo al inicio del mes |
| `interest` | number | Interés devengado ese mes |
| `payment` | number | Pago realizado ese mes |
| `endBalance` | number | Saldo al cierre |
| `cumulativeInterest` | number | Interés acumulado hasta ese mes (inclusive) |

⚠️ **No existe `principalPaid`.** Si el cliente lo necesita, se deriva:
`principalPaid = payment - interest`.

---

## 5. Checklist de paridad para el puerto

Lo más fácil de equivocar al portar a Kotlin/Swift:

- [ ] `annualInterestRate` se divide entre 100 (es %); `minimumPaymentRate` no (es decimal).
- [ ] Interés se capitaliza **antes** de restar el pago.
- [ ] Tasa mensual = anual/12 simple — sin tasa efectiva.
- [ ] `simulate12Months` corta el array al liquidar; no rellena con ceros.
- [ ] `startingBalance` usa `lastStatementBalance ?? currentBalance` (0 es válido).
- [ ] `computeNoInterestPayment` usa `lastStatementBalance` solo si `!= null && > 0`.
- [ ] Clamp de día al último del mes en `getNextPaymentDate` (mes actual y siguiente).
- [ ] `daysUntilPayment` = días de calendario, nunca negativo.
- [ ] `getUtilization`: umbrales 0.3 / 0.7; `creditLimit = 0` → `ratio = 0`.
