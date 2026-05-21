# Plan de trabajo — Integración móvil de cambios multi-módulo + fixes

**Fecha:** 2026-05-13
**Audiencia:** Desarrollador de la app móvil (Android/KMM)
**Backend de referencia:** rama `main` de `personal-dashboard` después del merge de Fase D3 (`dc97fea`) y el hotfix de balance/tarjetas (`541651c`)

**Documentos relacionados:**

- `docs/2026-05-03-plan-mejoras-multimodulo.md` — plan completo (12/14 fases cerradas)
- `docs/2026-05-13-fix-balance-y-dias-tarjeta.md` — bugs resueltos en backend que la app **NO debe replicar**
- `docs/mobile/SYNC_ENTITIES.md` — contrato actual de sync (necesita extenderse, ver §3)
- `docs/mobile/DATABASE_SCHEMA.md` — esquema previo (desactualizado respecto a este plan)

---

## 0. TL;DR

El backend cerró 12 fases entre el 2026-05-03 y el 2026-05-08 que añadieron **14 tablas nuevas, ~25 columnas nuevas en tablas existentes y 6 enums nuevos**. La app móvil debe:

1. Regenerar el schema SQLDelight y los DTOs Ktor para alinearlos con `prisma/schema.prisma` actual (39 tablas).
2. Decidir qué módulos nuevos se exponen en el cliente y, para cada uno, declarar las entidades en `code/lib/sync/entities.ts` antes de implementarlas en el cliente.
3. Replicar dos cálculos en cliente (balance total y días para pagar tarjeta) reutilizando la lógica corregida del backend — **no implementar la fórmula vieja**.
4. Soportar dos enums nuevos sensibles a la UI (`FoodRating`, `DietPlan`) y un campo `gpsTrace Json` cuyo formato hay que respetar.
5. **Mantener paridad visual con la web** (§5): cada nueva pantalla en la app debe parecerse lo más posible a su contraparte web, respetando paleta, jerarquía de información y patrón de navegación.

El plan está organizado en **5 sprints móviles** (M1–M5) alineados con los tracks del backend. Cada sprint = un PR independiente de la app móvil, build verde + smoke test contra `dashboard-postgres` real.

---

## 1. Apps de referencia (inspiración del rediseño)

El rediseño no se hizo en abstracto: cada track del backend se basó en una app específica del mercado. La app móvil debe estudiarlas antes de implementar su sprint correspondiente, porque las decisiones de UX (qué se mide, dónde se muestra, qué se gamifica) replican patrones probados.

| Track | App de referencia | Plataforma | Qué tomamos | Sprint móvil |
|---|---|---|---|---|
| A — Finance | **Neko Money** | iOS | Cash flow calendar (hub), bills recurrentes con countdown, safe-to-spend del día, optimizer de tarjetas con anillo de utilización, recordatorios proactivos | M2 |
| C — Gym | **Strava** | iOS / Android | 1RM estimado y PRs, splits/laps de carrera/ciclismo, zonas de FC (Z1–Z5), traza GPS sobre mapa, heatmap anual estilo GitHub, achievements/badges con toast, "live record" mode con timer grande | M3 / M4 |
| D — Nutrition | **Lifesum** | iOS / Android | Water tracker con quick-actions, body measurements + BMI, food rating semáforo (verde/amarillo/rojo), AI photo logging del plato, life score semanal con anillo, meal plans (keto/mediterráneo/etc.), sync fitness ↔ nutrición | M4 / M5 |

**Notas de calibración:**

- **No copiar 1:1** la marca o paleta de las apps de referencia. Estamos construyendo nuestra propia identidad sobre Tailwind + shadcn/ui (ver §5).
- Sí copiar **layout y jerarquía**: dónde va el número grande, qué chips informativos rodean el dato, cómo se gamifica el progreso.
- En caso de duda entre dos patrones, ganar el que ya esté implementado en la web — la consistencia entre clientes pesa más que un patrón "más bonito" de la app referencia.

---

## 2. Estado del backend que el móvil debe conocer

### 2.1 Schema y migraciones aplicadas (post 2026-05-02)

| Migración | Fecha | Aporta |
|---|---|---|
| `20260504043747_add_recurring_bills` | 05-04 | `RecurringBill`, enums `RecurrenceFrequency` y `BillKind` |
| `20260504130617_add_cc_payment_optimizer_fields` | 05-04 | `CreditCard.minimumPaymentRate`, `lastStatementBalance`, `lastStatementDate` |
| `20260504134604_add_installments` | 05-04 | `InstallmentDebt`, enum `InstallmentKind` |
| `20260505195228_add_workout_one_rm` | 05-05 | `Exercise.estimatedOneRm`, modelo `OneRmRecord` |
| `20260505203939_add_cardio_splits_and_hr` | 05-05 | `CardioSplit`, `CardioHeartRateZone`, `CardioSession.gpsTrace/maxHeartRate`, `User.maxHeartRate/restingHeartRate` |
| `20260506222956_add_workout_streaks` | 05-06 | `WorkoutStreak` |
| `20260506230215_add_achievements` | 05-06 | `Achievement`, `UserAchievement`, enum `AchievementCategory` |
| `20260506235402_add_water_and_body_measurements` | 05-06 | `WaterIntake`, `WaterGoal`, `BodyMeasurement`, `User.heightCm/targetWeightKg` |
| `20260507000905_add_food_rating_and_ai_logs` | 05-07 | enum `FoodRating`, `FoodItem.rating/ratingScore`, `MealAiLog` |
| `20260508013535_add_life_score_and_diet_plans` | 05-08 | enum `DietPlan`, `User.activeDietPlan`, `NutritionGoal.dietPlan`, `LifeScore`, `DietPlanTemplate` |

> **Fuente de verdad:** `code/prisma/schema.prisma` (ahora 39 tablas). Regenerar el SQLDelight contra producción tras `make backup && make up`.

### 2.2 Fases que NO existen aún en backend

- **B1 — Notifications genérico:** schema (NotificationPreference, PushSubscription, extender Notification) **no se ha implementado**. El móvil aún no recibirá notificaciones unificadas. Posponer cualquier feature de push hasta que B1 cierre.
- **B2 — Cron de reminders multi-módulo:** depende de B1.

Si el equipo móvil quiere adelantar push, coordinar con backend para que B1 entre en el sprint M3 (ver §4.3).

---

## 3. Bugs resueltos en backend — replicar lógica, no la versión vieja

Estos son los errores que se acaban de corregir en el dashboard. **Si la app móvil tiene código equivalente en cliente, hay que portar el fix antes de cualquier release nuevo.**

### 3.1 Bug — Balance total no convertía USD a MXN

**Backend afectado:** `code/lib/finance/account-utils.ts`, `code/lib/finance/cashflow.ts`, `FinancialAccountList.tsx`, `app/dashboard/finance/page.tsx`.

**Cómo era el bug:** `accounts.reduce((sum, a) => sum + a.balance, 0)` ignoraba `a.currency`. Una cuenta `$100 USD` se sumaba como `$100 MXN`.

**Cómo se arregló:**

- `calculateTotalBalance` agrupa por `currency`, llama una sola vez a `getUSDtoMXNRate()` (cacheado 1h) y devuelve un desglose:

```ts
{
  total,                  // total en moneda base (MXN)
  totalMXN,               // suma directa de MXN
  totalUSD,               // suma original USD (sin convertir)
  totalUSDConverted,      // USD → MXN ya convertido
  exchangeRate,           // tipo de cambio aplicado
  accountCount,
  currency: "MXN",
  unknownCurrencies,      // divisas no soportadas → excluidas
}
```

- `getLiquidBalance` ahora delega en `summarizeBalances(rows)` para que el calendario y safe-to-spend sean coherentes con la card de balance.
- Componente compartido `AccountBalanceSummary` (variants `compact` / `hero`).

**Qué debe hacer el móvil:**

1. En el repo de la app, eliminar cualquier `accounts.sumOf { it.balance }` o equivalente Kotlin.
2. Implementar `summarizeBalances(rows, usdToMxnRate)` puro (sin red) en `shared/feature/finance/` y consumir el `exchangeRate` que **el backend ya expone** vía:
   - opción A: nueva ruta `GET /api/mobile/finance/exchange-rate` (proponerla si no existe; backend ya tiene el helper `getUSDtoMXNRate()` cacheado).
   - opción B: cliente cachea el último rate junto al pull (TTL 1h) y usa fallback `17.5` igual que el backend (`code/lib/finance/exchange-rate.ts`).
3. Mostrar el desglose por divisa + el rate aplicado debajo del total (no solo el número grande).
4. Excluir y marcar en amarillo cualquier `account.currency ∉ {MXN, USD}` — coincide con `unknownCurrencies` en backend.

> **Decisión recomendada:** opción A. Tener una sola fuente del rate evita drift entre clientes. Pedir al backend la ruta y avanzar mientras tanto con un mock.

### 3.2 Bug — `calculateDaysToPayment` daba días erróneos

**Backend afectado:** `code/lib/finance/card-utils.ts:34-64` (calculaba pago siempre el mes siguiente al corte).

**Cómo era el bug:** asumía pago en el mes siguiente al corte; rompía cuando `paymentDay > cutoffDay` (común en bancos MX: corte 5, pago 25 del MISMO mes) y en cruces de fin de mes / febrero con corte 30/31.

**Cómo se arregló (lógica que el cliente debe portar 1:1):**

1. **Próximo corte:**
   - si `hoy.day <= cutoffDay` → corte = `cutoffDay` del mes actual
   - sino → corte = `cutoffDay` del mes siguiente
   - clampear: si `cutoffDay > daysInMonth(mes)` usar el último día del mes (febrero, etc.)

2. **Fecha de pago del ciclo que cierra en ese corte:**
   - si `paymentDay > cutoffDay` → pago en el **mismo mes** que el corte
   - si `paymentDay <= cutoffDay` → pago en el **mes siguiente** al corte
   - mismo clampeo aplicado a `paymentDay`

3. `daysToPayment = differenceInCalendarDays(pagoStartOfDay, hoyStartOfDay)`.

4. `isAfterCutoff` considera también el **corte del mes anterior**: si el corte ya pasó (sea de este mes o del previo) y faltan ≤ 20 días para el pago, el badge verde sigue siendo correcto.

**Qué debe hacer el móvil:**

1. Si tienes en el cliente un `calculateDaysToPayment(card, today)` o similar (`CardRecommendation`, "Mejores tarjetas hoy"), reescribirlo con la lógica de arriba.
2. Usar `kotlinx.datetime` (`LocalDate`, `DatePeriod`, `daysUntil`) — equivalentes a `date-fns` del backend.
3. Implementar un `clampDayToMonth(year, month, day)` privado (idéntico al del backend).
4. Replicar los 16 casos de regresión de `code/scripts/verify-card-days.ts` como tests unitarios Kotlin antes de mergear:
   - `paymentDay > cutoffDay` y `paymentDay < cutoffDay`
   - día exacto del corte (hoy == cutoffDay)
   - cruce de año (28 dic → enero siguiente)
   - febrero no bisiesto con corte 30 → clamp 28
   - enero con corte 31, pago 5 → cruce a febrero
5. Probar el badge "después del corte" en cruces de mes (día 1 con corte 31 del mes anterior).

> **Heurística de regresión que vale para los dos bugs:** si en el cliente hay aritmética manual de fechas (`month++`, `month % 12`) o `sum + balance` sin pivote de divisa, asumir que está mal y migrar antes de release.

---

## 4. Plan por sprint para el cliente móvil

Cada sprint = un PR independiente. Pre-commit: build + lint + tests + smoke contra `dashboard-postgres` en dev.

### 4.1 Sprint M1 — Fundación (sync + bug fixes + 1RM)

**Bloquea a:** M2, M3, M4, M5.

Tareas:

- [ ] Regenerar SQLDelight contra `prisma/schema.prisma` actual. Confirmar `migration_lock.toml` apunta a `20260508013535_add_life_score_and_diet_plans` o posterior.
- [ ] Aplicar los dos fixes de §3 en cualquier pantalla actual de Finanzas. Cubrir con tests Kotlin de regresión.
- [ ] Coordinar con backend para registrar en `code/lib/sync/entities.ts` las entidades nuevas que se vayan a sincronizar (ver §4.6 tabla de prioridad). Por defecto: empezar por `recurring_bill`, `installment_debt`, `one_rm_record`, `water_intake`, `water_goal`, `body_measurement`, `workout_streak`.
- [ ] Implementar `summarizeBalances` puro en `shared/` (no I/O) y unit-testearlo.
- [ ] Implementar `calculateDaysToPayment` puro en `shared/` con los 16 tests del backend.
- [ ] Catalog: confirmar que `GET /api/mobile/catalog` aún funciona; no hay catálogos nuevos en este batch, pero D2/D3 traerán cambios futuros (no en este sprint).

Verificación: tests verdes, app construye, pull/push sigue funcionando con las entidades viejas; las nuevas devolverán `unknown_entity` hasta que backend las registre.

### 4.2 Sprint M2 — Finanzas (Track A: A1, A4, A5) — inspiración Neko Money

**Depende de:** M1.

Entidades sync nuevas:

- `recurring_bill` (`RecurringBill`) — userScoped, order 1.
- `installment_debt` (`InstallmentDebt`) — userScoped, order 1.

Campos nuevos en entidades existentes:

- `CreditCard`: `minimumPaymentRate Float @default(0.05)`, `lastStatementBalance Float?`, `lastStatementDate DateTime?`. Añadir columnas en SQLDelight + UI de edición opcional ("Optimizer (opcional)" igual que el form web).

Tareas:

- [ ] Pedir a backend incluir `recurring_bill` y `installment_debt` en `code/lib/sync/entities.ts` + actualizar `docs/mobile/SYNC_ENTITIES.md`.
- [ ] Modelar enums en Kotlin:
  - `RecurrenceFrequency` { DAILY, WEEKLY, BIWEEKLY, MONTHLY, BIMONTHLY, QUARTERLY, YEARLY }
  - `BillKind` { SUBSCRIPTION, UTILITY, RENT, INSURANCE, LOAN, MEMBERSHIP, OTHER }
  - `InstallmentKind` { CC_MSI, PERSONAL_LOAN, BNPL }
- [ ] Pantalla "Bills" con expansión a ocurrencias (port de `lib/finance/bills.ts:expandBillToOccurrences`). Si la app no quiere reimplementar el motor de proyección, exponer `GET /api/finance/cashflow?from=&to=` (ya existe) y consumir.
- [ ] Pantalla "Deudas" (Installments) con barra de progreso `paidInstallments / totalInstallments`.
- [ ] CC Optimizer: porte de `lib/finance/cc-optimizer.ts` — utilización (verde<30/ámbar<70/rojo≥70), `computeNoInterestPayment`, simulación 12 meses. Reusar `calculateDaysToPayment` corregido (§3.2).

Verificación: crear bill mensual día 5 desde móvil, hacer pull en web → aparece en `/dashboard/finance/bills`. Mismo flujo inverso. Smoke en `dashboard-postgres` dev.

### 4.3 Sprint M3 — Gym + Notifications base (Track C parcial + B1) — inspiración Strava

**Depende de:** M1. Coordinación necesaria con backend para B1.

Entidades sync nuevas:

- `one_rm_record` (`OneRmRecord`) — userScoped, order 2 (referencia exerciseTypeId del catálogo).
- `workout_streak` (`WorkoutStreak`) — userScoped @unique, order 1. Computado por backend; cliente solo lee.
- `cardio_split` (`CardioSplit`) — nested bajo `cardio_session`, order 3.
- `cardio_heart_rate_zone` (`CardioHeartRateZone`) — nested bajo `cardio_session`, order 3. `@@unique([sessionId, zone])`.

Campos nuevos:

- `Exercise.estimatedOneRm Float?`.
- `CardioSession.gpsTrace Json?`, `CardioSession.maxHeartRate Int?`.
- `User.maxHeartRate Int?`, `User.restingHeartRate Int?`.

`gpsTrace` shape (respetar 1:1 con backend):

```ts
Array<{ lat: number, lng: number, elevation?: number, timestamp: string }>
```

- Si la app captura GPS, serializar igual antes del push.
- Si no, dejar `gpsTrace = null` y porte solo de splits/HR zones.

Tareas:

- [ ] Pedir a backend registrar las 4 entidades nuevas en `entities.ts`. `cardio_split` y `cardio_heart_rate_zone` necesitan `parentRef` igual que `exercise` bajo `workout`.
- [ ] Settings de cardio: edición de `maxHeartRate` / `restingHeartRate` (en `User`). Puede ir en pantalla de perfil del usuario.
- [ ] Heatmap + Streaks: el `WorkoutStreak` lo recomputa backend en cada `workout/cardio` create/update/delete; cliente solo refresca tras pull. Si la app quiere render offline, replicar `recomputeStreak` puro contra cache local.
- [ ] **B1 Notifications (coordinado con backend):** definir `NotificationPreference`, extender `Notification` y crear `PushSubscription`. La app es la que aporta `endpoint`, `keys`, `deviceId`. Hasta que cierre B1 no hay push.
- [ ] Achievements (Fase C4) — ver M4. El catálogo (36 logros) puede precargarse desde el catalog endpoint o pedirse adicional `/api/achievements/catalog`. Decidir antes de M4.

Verificación: workout con 3 sets → after push, `Exercise.estimatedOneRm` se denormaliza en server (no en cliente). Crear cardio con splits → pull en otro dispositivo trae los `cardio_split` ordenados por `splitNumber`.

### 4.4 Sprint M4 — Achievements + Live Record + Nutrición foundation (Track C4 + D1) — inspiración Strava + Lifesum

**Depende de:** M3.

Entidades sync nuevas:

- `user_achievement` (`UserAchievement`) — userScoped, order 1. `@@unique([userId, achievementId])`.
- `water_intake` (`WaterIntake`) — userScoped, order 1.
- `water_goal` (`WaterGoal`) — userScoped @unique, order 1.
- `body_measurement` (`BodyMeasurement`) — userScoped, order 1, **soft delete** (`deletedAt`).

Catálogo (NO sync):

- `Achievement` (catálogo de 36 logros) → consumir vía nuevo endpoint o extender `GET /api/mobile/catalog`. Idempotente, viene con `icon`, `threshold (Json)`, `sortOrder`. Cachear localmente.
- `DietPlanTemplate` (catálogo de 7 dietas) → mismo tratamiento. Mejor en `/api/mobile/catalog` con ETag.

Campos nuevos en `User`:

- `User.heightCm Float?`, `User.targetWeightKg Float?` (composición corporal).

Tareas:

- [ ] Pedir a backend registrar `user_achievement`, `water_intake`, `water_goal`, `body_measurement` en `entities.ts`.
- [ ] Catálogo de Achievements + DietPlanTemplate vía catalog endpoint (ETag → 304). Confirmar con backend dónde se expondrán (extender `/api/mobile/catalog` es lo más simple).
- [ ] UI Live Record (port de `app/dashboard/workouts/record/`): timer global, set counter, rest timer 90s con beep, guard al cerrar app. Equivalente Android: foreground service + WakeLock + audio focus.
- [ ] Toast/notificación local de "Logro desbloqueado" cuando un pull trae nuevos `UserAchievement` con `notified=false`. Marcar `notified=true` en cliente y propagar en el próximo push.
- [ ] Water Tracker: 3 quick-actions (+250/+500/+750), progreso al `WaterGoal.dailyGoalMl`. Eliminación = hard delete (no hay soft delete en `WaterIntake`).
- [ ] BodyMeasurement: form con 9 campos (`weightKg`, `bodyFatPercent`, `waistCm`, `hipCm`, `chestCm`, `armCm`, `thighCm`, `neckCm`, `restingHeartRate`). Cuidado: este `restingHeartRate` es la lectura del día, NO el del perfil de usuario (ese vive en `User.restingHeartRate`). No mezclar.
- [ ] BMI calculado en cliente: `weight / (height/100)²` usando `User.heightCm`. Si `heightCm` es null, ocultar BMI hasta que el usuario lo capture en pantalla de perfil.

### 4.5 Sprint M5 — Nutrición avanzada (Track D2 + D3) — inspiración Lifesum

**Depende de:** M4.

Entidades sync nuevas:

- `meal_ai_log` (`MealAiLog`) — userScoped, order 2 (FK opcional a `meal`). Mantener `status` (PENDING|PROCESSED|FAILED), `inputType` (PHOTO|VOICE|TEXT), `aiResponse Json`.
- `life_score` (`LifeScore`) — userScoped, order 1. `@@unique([userId, weekStart])`. Computado por backend; cliente solo lee.

Catálogo (NO sync):

- `DietPlanTemplate` (ya cubierto en M4 si se hizo).

Campos nuevos en entidades existentes:

- `FoodItem.rating FoodRating?` (GREEN|YELLOW|RED), `FoodItem.ratingScore Float?`. **El cliente NO debe calcularlo** — el backend lo persiste vía `computeFoodRating` al guardar la comida. Si el cliente quiere mostrar rating en vivo durante la captura, replicar `lib/nutrition/food-rating.ts` (~50 líneas, heurística pura) y marcar el resultado como "preview" hasta que el push devuelva el valor canónico.
- `NutritionGoal.dietPlan DietPlan?` (snapshot del día).
- `User.activeDietPlan DietPlan @default(BALANCED)`.

Enums Kotlin:

- `FoodRating { GREEN, YELLOW, RED }` — badge tricolor en cards de food/meal.
- `DietPlan { BALANCED, KETO, MEDITERRANEAN, HIGH_PROTEIN, LOW_CARB, VEGAN, VEGETARIAN, CUSTOM }`.

Tareas:

- [ ] AI logging: PhotoUpload + VoiceRecord (MediaRecorder Android, cap 60s, m4a) + entrada de texto. Submit a `POST /api/nutrition/ai-log` (HTTP 202), polling a `GET /api/nutrition/ai-log/{id}` hasta `status=PROCESSED|FAILED`. Renderizar `aiResponse` como suggestions editables (formato `parseAiResponse` tolera `foods` / `items` / `foodItems`).
- [ ] **Requiere AICredential del usuario** (provider Gemini/OpenAI/Claude). El cliente solo dispara la pipeline; las keys viven en backend.
- [ ] Life Score: pantalla con anillo SVG (o Canvas) + historial 12 semanas. Score computado por backend en `current week` live, `past weeks` persistidas en `LifeScore`. Cliente solo lee y muestra. Endpoint `GET /api/nutrition/life-score?history=12`.
- [ ] Diet Plans: grid de 7 plans desde catálogo. Apply via `POST /api/nutrition/diet-plans/apply` (Zod-validated). Backend hace la transacción de cambiar `User.activeDietPlan` + crear `NutritionGoal` de hoy.
- [ ] Banner "Calorías ajustadas hoy: 2200 (workout +400)" → consumir `GET /api/nutrition/goals/today` que devuelve `{ goal, activePlan, adjustment }` en un solo round-trip.

Verificación: enviar foto de plato desde móvil → el meal aparece con `aiLogs[0].status = PROCESSED` y suggestions en `aiResponse`. Aplicar plan KETO desde móvil → `User.activeDietPlan = KETO` confirmado en pull y el goal de hoy refleja las macros (25/5/70).

### 4.6 Tabla de prioridad de entidades a sincronizar

| # | Entidad sync (propuesta) | Modelo Prisma | Sprint | Prioridad | Notas |
|---|---|---|---|---|---|
| 16 | `recurring_bill` | `RecurringBill` | M2 | Alta | userScoped |
| 17 | `installment_debt` | `InstallmentDebt` | M2 | Alta | userScoped |
| 18 | `one_rm_record` | `OneRmRecord` | M3 | Media | order 2 (FK exerciseTypeId) |
| 19 | `workout_streak` | `WorkoutStreak` | M3 | Media | @unique userId, read-only en cliente |
| 20 | `cardio_split` | `CardioSplit` | M3 | Media | nested bajo cardio_session |
| 21 | `cardio_hr_zone` | `CardioHeartRateZone` | M3 | Media | nested bajo cardio_session |
| 22 | `user_achievement` | `UserAchievement` | M4 | Alta | catálogo aparte vía /catalog |
| 23 | `water_intake` | `WaterIntake` | M4 | Alta | userScoped, hard delete |
| 24 | `water_goal` | `WaterGoal` | M4 | Alta | @unique userId |
| 25 | `body_measurement` | `BodyMeasurement` | M4 | Alta | soft delete (deletedAt) |
| 26 | `meal_ai_log` | `MealAiLog` | M5 | Media | userScoped, status polling |
| 27 | `life_score` | `LifeScore` | M5 | Baja | read-only en cliente |

> El número en la primera columna es propuesta; el order final se asigna al editar `code/lib/sync/entities.ts`. Tablas que NO sincronizan (catálogos puros, audit, fiscal, on-chain) se mantienen igual que en `docs/mobile/SYNC_ENTITIES.md` §0.

---

## 5. UI actual del dashboard web — paridad visual objetivo

La app móvil **no necesita ser idéntica píxel-a-píxel** a la web, pero sí debe sentirse como "la misma app en otro factor de forma". Esta sección documenta el sistema visual vigente para que las pantallas nuevas en el móvil encajen.

### 5.1 Layout y navegación

**Desktop (≥ md):**

- **Sidebar fija a la izquierda** de 256px (`w-64`), fondo `bg-gray-900`, header `bg-gray-800` con título "Panel Personal".
- Items de navegación con icon (Heroicons outline 24×24) + label, padding `px-4 py-3`, esquinas `rounded-lg`. Activo: fondo `bg-gray-800` + texto `text-white`; inactivo: `text-gray-400 hover:bg-gray-800 hover:text-white`.
- Footer del sidebar: versión en `text-gray-500 text-sm`.

**Mobile (< md):**

- **Bottom nav** con 5 tabs visibles: Inicio, Entrenamiento, Finanzas, Nutrición, Familia (+ botón "Más" que abre un drawer con Logros y Analítica).
- **Header superior** con menú hamburguesa que abre el `MobileDrawer` (mismo contenido que la sidebar desktop).
- `main` con `overflow-y-auto` y `pb-16` para que el contenido no quede bajo el bottom nav (`pb-2` cuando el teclado está visible — ver hook `useKeyboardVisible`).

> **Implicación para móvil:** la app debe replicar el patrón **bottom nav de 5 tabs + drawer "Más"**, no una sidebar permanente. La paridad de iconos es importante (Heroicons outline → equivalente Material Symbols Outlined).

### 5.2 Paleta y modo oscuro

- **Light:** fondo `bg-gray-50` / `bg-white`, texto `text-gray-900`, bordes `border-gray-200`.
- **Dark:** fondo `bg-gray-900`, texto `text-gray-100`, bordes `border-gray-700`. **Soportado en TODOS los componentes** vía clases `dark:` de Tailwind.
- **Acentos semánticos** (consistentes en los tres tracks):
  - Éxito / saludable / verde semáforo: `emerald-500 → emerald-700` (`from-emerald-600 to-emerald-700` para CTAs).
  - Advertencia / ámbar semáforo: `amber-500 → amber-600`.
  - Peligro / rojo semáforo: `rose-500 → rose-700`.
  - Información / agua: `sky-400 → blue-500` (gradient).
  - Achievements / oro: `amber-400 / yellow-500` + flame icon.
  - Violeta: `violet-*` reservado para installments/deudas y para diferenciarlas visualmente de bills regulares.

### 5.3 Cards y componentes recurrentes

**Patrón de card "hero" (Safe-to-Spend, Water Tracker, Streak):**

- Esquinas grandes (`rounded-xl` o `rounded-2xl`).
- Gradiente sutil de fondo: `bg-gradient-to-br from-{tint}-50 to-{tint}-100` en light, `dark:from-{tint}-950/30 dark:to-{tint}-950/20` en dark.
- Borde tintado: `border border-{tint}-200 dark:border-{tint}-900/40`.
- Padding `p-4` (compact) o `p-6` (hero).
- Número grande arriba (texto `text-3xl font-bold`), label descriptivo abajo (`text-sm text-gray-500 dark:text-gray-400`).

**Botones quick-action (+250/+500/+750 de agua, set counter live record):**

- `rounded-lg`, borde tintado, fondo blanco en light / `bg-gray-800` en dark.
- Touch target ≥ 44px de alto, `active:scale-95` para feedback táctil.

**Progress bars (utilization de tarjetas, water goal, installment progress):**

- Track `bg-gray-200 dark:bg-gray-700`, height 8–10px, `rounded-full`.
- Fill `bg-gradient-to-r from-{color}-400 to-{color}-500`, `transition-all` para animar cambios.

**Tabs / Mode tabs (FinanceModeTabs, WorkoutModeTabs):**

- Fila horizontal scrollable en móvil, fija en desktop.
- Tab activo: fondo `bg-white dark:bg-gray-800` + sombra ligera + texto `text-gray-900 dark:text-white`.
- Tab inactivo: texto `text-gray-500`, sin fondo, hover `bg-gray-100`.

**Badges (food rating semáforo, achievement category, bill kind):**

- Pill `rounded-full px-2 py-0.5 text-xs font-semibold`.
- Variantes por color exactamente alineadas con la paleta semántica de §5.2.

### 5.4 Pantallas clave a replicar (referencia visual)

| Pantalla web | Componente raíz | Inspiración | Detalles a copiar en móvil |
|---|---|---|---|
| `/dashboard/finance` (home) | `app/dashboard/finance/page.tsx` | Neko Money | Hero card `AccountBalanceSummary` (variant compact) + `SafeToSpendCard` + `Top3CardsWidget` + mini-calendar |
| `/dashboard/finance/calendar` | `FinanceCalendar.tsx` + `DayDetailDrawer.tsx` | Neko Money | Grid mensual, día neto positivo verde / proyección negativa ámbar, sidebar upcoming bills countdown |
| `/dashboard/finance/cards/organizer` | `CreditCardOrganizer.tsx` | Neko Money | Grid de cards con anillo de utilización (verde/ámbar/rojo) + countdown a pago + CTA "Pagar ahora" |
| `/dashboard/workouts` (home) | `app/dashboard/workouts/page.tsx` | Strava | `StreakCard` con flame icon + botón "▶︎ Empezar entrenamiento" + lista de últimos workouts |
| `/dashboard/workouts/record` | `LiveRecordRoot.tsx` | Strava | UI oscura, timer global tamaño masivo, contador de sets, rest timer con barra de progreso y beep |
| `/dashboard/workouts/calendar` | `WorkoutHeatmap.tsx` | Strava (GitHub graph) | Grid 53×7 anual, intensidad por volumen (4 tonos), tooltip por día |
| `/dashboard/workouts/[id]` (cardio) | `SplitsTable.tsx` + `HrZonesChart.tsx` + `GpsRouteMap.tsx` | Strava | Tabla de splits con highlight del más rápido + BarChart horizontal de Z1–Z5 + mapa con la traza |
| `/dashboard/nutrition` (home) | `app/dashboard/nutrition/page.tsx` | Lifesum | `WaterTrackerCard` arriba + lista de meals del día con badge de rating (semáforo) |
| `/dashboard/nutrition/score` | `LifeScoreCard.tsx` + `LifeScoreHistoryChart.tsx` | Lifesum | Anillo SVG con score 0–100 + 3 dimensiones inline + LineChart 12 semanas con líneas referencia 50/75 |
| `/dashboard/nutrition/plans` | `DietPlanGrid.tsx` | Lifesum | Grid de 7 cards con icon, nombre, macros %, CTA "Aplicar plan" |
| `/dashboard/achievements` | `AchievementGrid.tsx` | Strava | Tabs por categoría + cards con icon + nombre + estado bloqueado/desbloqueado + progress bar |

### 5.5 Toasts, modales y feedback

- **Achievement unlock toast:** modal animado (slide-in desde top o bottom), fondo oscuro, icon ámbar, label "🏆 Logro desbloqueado", nombre del achievement, auto-dismiss a los ~4s. Implementado en `AchievementToastProvider` con polling cada 60s + on-focus.
- **Beep de rest timer:** Web Audio API (`OscillatorNode` 800 Hz, 200ms). Móvil: equivalente con `MediaPlayer` o `SoundPool` (preferible para latencia baja).
- **Confirmaciones destructivas:** `Dialog` shadcn (overlay oscuro + card centrada). Móvil: `AlertDialog` Material 3.

### 5.6 Tipografía y espaciado

- **Familia:** sistema (Tailwind default — `font-sans` resuelve a `ui-sans-serif`). Móvil: usar la stack del sistema (Roboto en Android, San Francisco en iOS).
- **Escala:** `text-xs` (12px) badges → `text-sm` (14px) labels → `text-base` (16px) body → `text-lg` (18px) section title → `text-3xl` (30px) hero number.
- **Pesos:** 400 (regular) body, 600 (semibold) labels y subtítulos, 700 (bold) números hero y CTAs.
- **Espaciado:** múltiplos de 4px (Tailwind default). Padding card `16/24px`, gap entre cards `16px`, margen entre secciones `24/32px`.

### 5.7 Iconografía

- Set actual: **Heroicons v2 outline** (24×24, stroke 1.5).
- Equivalentes recomendados móvil: **Material Symbols Outlined** (Android) o **SF Symbols** (iOS). Mantener consistencia *dentro* de cada plataforma.
- Iconos clave usados en la nav: `HomeIcon`, `ChartBarIcon` (entrenamiento), `CurrencyDollarIcon` (finanzas), `CalendarIcon` (nutrición), `UserGroupIcon` (familia), `TrophyIcon` (logros), `ChartPieIcon` (analítica), `BanknotesIcon` (deudas), `FireIcon` (streaks).

---

## 6. Reglas de oro para el cliente móvil

- **Una sola fuente de verdad por cálculo crítico:** balance multi-divisa y días para pagar tarjeta deben portarse desde el backend, no reinventarse. Mantener tests de regresión 1:1 con los del backend (los 16 casos de `scripts/verify-card-days.ts` están dorados).
- **Catálogos vía `/api/mobile/catalog`**, NO vía sync. Achievement y DietPlanTemplate son nuevos catálogos — pedir su inclusión.
- **Soft delete vs hard delete:** `BodyMeasurement` y `RecurringBill` tienen `deletedAt`; `WaterIntake` no. Verificar por tabla en `schema.prisma` antes de modelar.
- **Computados por backend, lectura en cliente:** `WorkoutStreak`, `LifeScore`, `Exercise.estimatedOneRm`, `FoodItem.rating/ratingScore`. Si el cliente los calcula localmente, marcarlos como "preview" hasta que llegue el valor del próximo pull.
- **Json fields:** `CardioSession.gpsTrace`, `Achievement.threshold`, `UserAchievement.metadata`, `MealAiLog.aiResponse`, `LifeScore.breakdown`, `DietPlanTemplate.sampleMeals`. Tratar como `String` en SQLDelight y parsear con `kotlinx.serialization` en repo.
- **Currency awareness obligatorio.** Cualquier suma de `balance` o `amount` debe agrupar por `currency`. Por ahora solo MXN/USD; añadir advertencia para divisas desconocidas (igual que `unknownCurrencies` en backend).
- **NextAuth y JWT:** sin cambios. Token de móvil sigue siendo el mismo `/api/mobile/auth/...`. No tocar.
- **Paridad visual:** ante duda de diseño, copiar el patrón web (§5) antes que inventar. La app móvil y la web deben ser percibidas como el mismo producto.
- **Build verde antes de merge:** Gradle build + tests unitarios + smoke test contra `dashboard-postgres` dev (port `5434`) en `localhost`. Nada de force-push a main de la app.

---

## 7. Coordinación con backend

Pasos que requieren un PR en el repo del dashboard antes de que el móvil pueda integrar:

1. **Registro de entidades en `code/lib/sync/entities.ts`** (12 nuevas entradas, ver §4.6).
2. **Endpoint `GET /api/mobile/finance/exchange-rate`** (decidir si se crea o se inyecta en el pull). Recomendado: nuevo endpoint con cache 1h.
3. **Catálogo de Achievement + DietPlanTemplate** en `/api/mobile/catalog` (con ETag).
4. **B1 — Notifications genérico** (schema + endpoints): requisito blocking para push en M3+.

Estos cuatro items son los únicos que dependen del equipo backend. Lo demás se puede avanzar en la app contra el schema actual.

---

## 8. Verificación end-to-end por sprint

Cada sprint cierra cuando:

- [ ] Build + lint + unit tests verdes en la app.
- [ ] Smoke contra `localhost:5434` (Postgres dev del dashboard): crear desde móvil → pull en web → ver en `/dashboard/...`. Mismo flujo inverso.
- [ ] Migraciones del backend aplicadas en el entorno dev del móvil (`npx prisma migrate status` debe estar al día).
- [ ] **Captura comparativa web-vs-móvil** de las pantallas nuevas anexada al PR. La paridad visual no se aprueba con descripción, se aprueba con screenshots lado a lado.
- [ ] Reporte en `docs/mobile/YYYY-MM-DD-sprint-Mx.md` con bugs encontrados, decisiones tomadas y deuda técnica.
- [ ] Si se introduce un campo nuevo en `entities.ts`, actualizar `docs/mobile/SYNC_ENTITIES.md` (la sección 3 por entidad).

---

## 9. Riesgos y trade-offs

- **`gpsTrace Json` puede crecer.** Una carrera de 1h puede tener miles de puntos. Considerar downsample (1 punto cada 5–10s) antes de push para no inflar el payload de sync. Backend no truncará.
- **AI logging requiere n8n vivo.** Hasta que el flow `ai-meal-logger` se importe en n8n, el endpoint devuelve `status=FAILED` con mensaje. La app debe degradar elegantemente.
- **Achievements polling.** El dashboard usa polling cada 60s + on-focus a `/api/achievements/pending`. En móvil considerar Worker periódico o consumir las unlocks vía sync delta de `user_achievement` con `notified=false`.
- **Live Record Mode en Android.** Sin foreground service, el timer se pausa cuando la app va a background. Es un trade-off que no existe en web. Decidir si es feature mínimo viable o se posterga.
- **Conflict resolution.** El backend ya implementa `status: conflict` con `serverVersion`. Documentar en la app cómo se resuelve (overwrite local vs merge campo a campo) — por defecto `server wins` es lo más simple.
- **Paridad visual a contracorriente del SO.** Material Design espera ciertos patrones (FAB, ripples, app bar elevada). La paridad con la web puede chocar; permitir adaptaciones siempre que mantengan la jerarquía de información y la paleta semántica.

---

**Última actualización:** 2026-05-13
**Owner:** Backend (Claude Code) + Mobile dev (TBD)
**Próximo hito:** Sprint M1 — cerrar antes de cualquier release nuevo de la app móvil
