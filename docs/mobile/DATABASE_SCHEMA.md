# Database Schema — Reference for Android (KMM / SQLDelight)

> **Audiencia**: agente que está construyendo la app Android (KMM + SQLDelight).
> **Fuente de verdad**: `code/prisma/schema.prisma` (PostgreSQL 15, Prisma 5.22.0).
> Este documento es un mirror simplificado para consumo móvil — si hay discrepancia, **gana `schema.prisma`**.
> **Última sincronización con schema.prisma**: 2026-04-23 (39 tablas, 15 migrations).

---

## 1. Reglas globales (LEER PRIMERO)

### 1.1 Tipos primarios
- **IDs**: `String` (cuid) generado en el backend con `cuid()` (longitud ~25). En SQLDelight: `TEXT NOT NULL PRIMARY KEY`.
  - **Excepción**: `SyncDevice.id` es **UUID v4 generado por el cliente** (no cuid).
- **Timestamps**: `DateTime` en Prisma → `TEXT NOT NULL` en SQLDelight, formato **ISO-8601 UTC** (`2026-04-23T14:32:01.123Z`). Todas las marcas se intercambian en UTC; convertir a local solo para presentación.
- **Float** Prisma → `REAL` SQLDelight. **Int** → `INTEGER`. **Boolean** → `INTEGER` (0/1). **Json** → `TEXT` (serializa con kotlinx.serialization). **String[]** (Postgres array) → `TEXT` (JSON array serializado).
- **Enums**: en SQLDelight usa `TEXT` con `CHECK(col IN (...))` o un value adapter (kotlinx.serialization). Lista exhaustiva en §4.

### 1.2 Sincronización (LWW + tombstones)
Toda tabla sincronizable cumple:
- `userId TEXT NOT NULL` (aislamiento estricto — nunca emitas filas de otros users).
- `createdAt`, `updatedAt` siempre presentes.
- `deletedAt TEXT NULL` indica **soft delete** (tombstone). Al hacer push de un delete, el cliente envía `deletedAt = now()`; el servidor lo respeta como LWW.
- Resolución de conflictos en `/api/mobile/sync/push`: **last-write-wins** por `updatedAt`.
- Tablas marcadas como **No sync** en §3 son catálogos, auditoría o estado-server-only — no las pushees.

### 1.3 Convenciones de naming
- En PostgreSQL las tablas están en **snake_case** (ej. `workout_templates`).
- Los campos de Prisma están en **camelCase**, pero algunos tienen `@map` a snake_case (ej. `exercise_type_id`). En tu Ktor JSON serialization respeta el camelCase de Prisma — el backend ya hace esa traducción.

### 1.4 Catálogos (`CatalogItem`)
Es la tabla que centraliza: tipos/categorías de transacción, tipos de ejercicio, grupos musculares, equipamiento, relaciones familiares, etc. Características:
- Algunos items son **`isSystem = true`** (globales, `userId NULL`) — descárgalos vía `/api/mobile/catalog` con ETag.
- Otros son **per-user** (`userId NOT NULL`) — sincronízalos con el flujo normal de sync.
- Soporta jerarquía (self-relation `parentId`) y `level` 0..3.
- Discriminador: `catalogType` (string). Ver §5 para valores conocidos.

---

## 2. Modelos por módulo (resumen)

| Módulo | Tabla Postgres | Modelo Prisma | Sync | Notas clave |
|--------|----------------|---------------|------|-------------|
| **Auth** | `users` | `User` | parcial | No expongas `password`. El cliente solo recibe `id`, `name`, `email`, `image`, `role`. |
| Auth | `accounts` | `Account` | No | NextAuth — server only |
| Auth | `sessions` | `Session` | No | NextAuth — server only |
| Auth | `verification_tokens` | `VerificationToken` | No | Server only |
| **Profile** | `profiles` | `Profile` | Sí | 1-1 con User |
| **Gym** | `workouts` | `Workout` | Sí | Raíz; cascade a Exercise / CardioSession |
| Gym | `cardio_sessions` | `CardioSession` | Sí | 1-1 con Workout (sólo si type ≠ GYM) |
| Gym | `exercises` | `Exercise` | Sí | FKs opcionales a CatalogItem |
| Gym | `exercise_sets` | `ExerciseSet` | Sí | Hijos de Exercise |
| Gym | `workout_progress` | `WorkoutProgress` | Sí | Hijos de Exercise (analytics histórico) |
| Gym | `workout_templates` | `WorkoutTemplate` | Sí | `userId NULL` = público |
| Gym | `workout_template_exercises` | `WorkoutTemplateExercise` | Sí | Hijos de WorkoutTemplate |
| Gym | `cardio_template_targets` | `CardioTemplateTarget` | Sí | 1-1 con WorkoutTemplate |
| **Finance** | `financial_accounts` | `FinancialAccount` | Sí | Cuentas debit/cash/savings |
| Finance | `credit_cards` | `CreditCard` | Sí | Tarjetas con corte/pago |
| Finance | `transactions` | `Transaction` | Sí | Núcleo del módulo finance |
| Finance | `transaction_audit` | `TransactionAudit` | No | Solo lectura, write desde server |
| Finance | `investments` | `Investment` | Sí | — |
| Finance | `budgets` | `Budget` | Sí | unique `(userId, category, month)` |
| **Nutrition** | `meals` | `Meal` | Sí | Raíz |
| Nutrition | `food_items` | `FoodItem` | Sí | Hijos de Meal |
| Nutrition | `nutrition_goals` | `NutritionGoal` | Sí | unique en `date` (atención: global, no por user) |
| Nutrition | `meal_templates` | `MealTemplate` | Sí | `userId NULL` = público |
| Nutrition | `meal_template_items` | `MealTemplateItem` | Sí | Hijos de MealTemplate |
| **Family CRM** | `family_members` | `FamilyMember` | Sí | — |
| Family | `time_logs` | `TimeLog` | Sí | Tiempo de calidad por miembro |
| Family | `events` | `Event` | Sí | Cumpleaños, aniversarios |
| Family | `reminders` | `Reminder` | Sí | Tareas con prioridad |
| **Shared** | `notifications` | `Notification` | parcial | Solo descarga (server → client) |
| Shared | `catalog_items` | `CatalogItem` | sí (sistema vía ETag) | Ver §1.4 |
| Shared | `audit_logs` | `AuditLog` | No | Server only |
| Shared | `ai_credentials` | `AICredential` | No | Server only — apiKey encriptada |
| **OnChain** | `onchain_wallets` | `OnchainWallet` | Sí | Direcciones de wallets |
| OnChain | `onchain_transactions` | `OnchainTransaction` | parcial | Read-only en cliente; las escribe el cron de Covalent/Hyperliquid |
| OnChain | `onchain_token_inventory` | `OnchainTokenInventory` | No | Estado derivado server-side |
| OnChain | `onchain_fiscal_events` | `OnchainFiscalEvent` | No | Estado derivado server-side |
| **Fiscal** | `fiscal_profiles` | `FiscalProfile` | Sí | 1-1 con User |
| Fiscal | `fiscal_incomes` | `FiscalIncome` | Sí | unique opcional `transactionId` |
| Fiscal | `fiscal_deductions` | `FiscalDeduction` | Sí | FK obligatoria a CatalogItem |
| Fiscal | `fiscal_isr_calculations` | `FiscalIsrCalculation` | parcial | Generadas por isr-engine; lectura cliente |
| **Sync** | `sync_devices` | `SyncDevice` | server-managed | Cliente lo crea al login |
| Sync | `sync_operation_log` | `SyncOperationLog` | server-managed | Idempotencia de push |

**Total**: 39 tablas.

---

## 3. Esquema completo (camelCase, tipos de Prisma)

### 3.1 Auth & User

#### `User` (`users`)
```
id            String   @id (cuid)
name          String?
email         String   @unique
emailVerified DateTime?
password      String   // ❌ NO enviar al cliente
image         String?
role          Role     @default(USER)   // USER | ADMIN
createdAt     DateTime
updatedAt     DateTime
```

#### `Profile` (`profiles`) — 1-1 con User
```
id        String   @id
userId    String   @unique
bio       String?
birthday  DateTime?
phone     String?
country   String?
city      String?
timezone  String?
createdAt DateTime
updatedAt DateTime
```

> `Account`, `Session`, `VerificationToken` son internas de NextAuth — el cliente móvil **no las toca** (usa JWT propio vía `/api/mobile/auth/*`).

---

### 3.2 Gym Training

#### `Workout` (`workouts`)
```
id             String      @id
userId         String
name           String
type           WorkoutType @default(GYM)   // GYM | SWIMMING | RUNNING | CYCLING
date           DateTime
duration       Int?        // minutos
caloriesBurned Float?      // kcal
notes          String?
createdAt      DateTime
updatedAt      DateTime
deletedAt      DateTime?
```

#### `CardioSession` (`cardio_sessions`) — 1-1 con Workout (cuando type ≠ GYM)
```
id            String  @id
workoutId     String  @unique
distance      Float?              // m (swimming) | km (running/cycling)
distanceUnit  String  @default("km")   // "m" | "km"
pace          Float?              // min/km (running)
avgSpeed      Float?              // km/h (cycling)
maxSpeed      Float?              // km/h (cycling)
elevationGain Float?              // metros
avgHeartRate  Int?                // bpm
laps          Int?                // swimming
poolSize      Int?                // 25 | 50 m
strokeType    StrokeType?         // FREESTYLE | BACKSTROKE | BREASTSTROKE | BUTTERFLY | MIXED
createdAt, updatedAt, deletedAt
```

#### `Exercise` (`exercises`)
```
id             String  @id
workoutId      String
name           String?         // legacy, en transición
exerciseTypeId String?         // FK CatalogItem (catalogType='exercise_type')
muscleGroupId  String?         // FK CatalogItem (catalogType='muscle_group')
equipmentId   String?          // FK CatalogItem (catalogType='equipment')
sets           Int
reps           Int
weight         Float?
weightUnit     String  @default("kg")   // "kg" | "lbs"
notes          String?
createdAt, updatedAt, deletedAt
```

#### `ExerciseSet` (`exercise_sets`)
```
id         String   @id
exerciseId String
setNumber  Int       // 1, 2, 3...
reps       Int
weight     Float?
completed  Boolean  @default(true)
notes      String?
createdAt, updatedAt, deletedAt
```

#### `WorkoutProgress` (`workout_progress`)
```
id         String   @id
exerciseId String
date       DateTime
sets       Int
reps       Int
weight     Float
volume     Float       // sets * reps * weight
createdAt, updatedAt, deletedAt
```

#### `WorkoutTemplate` (`workout_templates`)
```
id          String              @id
userId      String?              // NULL = público
name        String
description String?
type        WorkoutType         @default(GYM)
isPublic    Boolean             @default(false)
difficulty  TemplateDifficulty?  // BEGINNER | INTERMEDIATE | ADVANCED
tags        String[]            @default([])
createdAt, updatedAt
```

#### `WorkoutTemplateExercise` (`workout_template_exercises`)
```
id             String   @id
templateId     String
exerciseTypeId String?
muscleGroupId  String?
equipmentId    String?
sets           Int
reps           Int
weight         Float?
weightUnit     String  @default("kg")
notes          String?
sortOrder      Int     @default(0)
createdAt, updatedAt
```

#### `CardioTemplateTarget` (`cardio_template_targets`) — 1-1 con WorkoutTemplate
```
id             String   @id
templateId     String   @unique
duration       Int?
distance       Float?
distanceUnit   String?  // "m" | "km"
caloriesBurned Int?
avgHeartRate   Int?
laps           Int?
poolSize       Int?
strokeType     String?
pace           Float?
elevationGain  Float?
avgSpeed       Float?
maxSpeed       Float?
createdAt, updatedAt
```

---

### 3.3 Finance

#### `FinancialAccount` (`financial_accounts`)
```
id          String       @id
userId      String
accountType AccountType   // DEBIT_CARD | CASH | SAVINGS
name        String
balance     Float        @default(0)
currency    String       @default("MXN")
icon        String?
color       String?
sortOrder   Int          @default(0)
isActive    Boolean      @default(true)
createdAt, updatedAt, deletedAt
```

#### `CreditCard` (`credit_cards`)
```
id                 String   @id
userId             String
name               String
creditLimit        Float
currentBalance     Float    @default(0)
annualInterestRate Float
cutoffDay          Int       // 1-31
paymentDay         Int       // 1-31
icon               String?
color              String?
sortOrder          Int      @default(0)
isActive           Boolean  @default(true)
createdAt, updatedAt, deletedAt
```

#### `Transaction` (`transactions`)
```
id            String   @id
userId        String
type          String?    // legacy: 'income' | 'expense'
category      String?    // legacy
typeId        String?    // FK CatalogItem (catalogType='transaction_type')
categoryId    String?    // FK CatalogItem (catalogType='transaction_category')
amount        Float
currency      String   @default("MXN")    // "MXN" | "USD"
description   String?
date          DateTime
fromAccountId String?    // FK FinancialAccount
creditCardId  String?    // FK CreditCard
toAccountId   String?    // referencia lógica para transfers (no FK)
createdAt, updatedAt, deletedAt
```

#### `Investment` (`investments`)
```
id           String   @id
userId       String
name         String
type         String?   // legacy
typeId       String?   // FK CatalogItem
amount       Float
currentValue Float?
purchaseDate DateTime
notes        String?
createdAt, updatedAt
```

#### `Budget` (`budgets`)
```
id         String   @id
userId     String
category   String?     // legacy
categoryId String?     // FK CatalogItem
limit      Float
month      DateTime    // YYYY-MM-01
spent      Float    @default(0)
createdAt, updatedAt, deletedAt
@@unique([userId, category, month])
```

---

### 3.4 Nutrition

#### `Meal` (`meals`)
```
id        String    @id
userId    String
name      String
mealType  MealType   // BREAKFAST | LUNCH | DINNER | SNACK
date      DateTime
notes     String?
createdAt, updatedAt, deletedAt
```

#### `FoodItem` (`food_items`)
```
id        String   @id
mealId    String
name      String
quantity  Float
unit      String       // g, ml, oz, cup, etc.
calories  Float?
protein   Float?       // g
carbs     Float?       // g
fats      Float?       // g
createdAt, updatedAt, deletedAt
```

#### `NutritionGoal` (`nutrition_goals`)
```
id        String   @id
userId    String
calories  Float
protein   Float
carbs     Float
fats      Float
date      DateTime @unique  // ⚠️ unique global; pendiente revisión
createdAt, updatedAt, deletedAt
```

#### `MealTemplate` (`meal_templates`)
```
id            String     @id
userId        String?    // NULL = público
name          String
description   String?
mealType      MealType?
isPublic      Boolean    @default(false)
tags          String[]   @default([])
totalCalories Float      @default(0)
totalProtein  Float      @default(0)
totalCarbs    Float      @default(0)
totalFats     Float      @default(0)
createdAt, updatedAt
```

#### `MealTemplateItem` (`meal_template_items`)
```
id         String   @id
templateId String
name       String
quantity   Float
unit       String
calories   Float?
protein    Float?
carbs      Float?
fats       Float?
sortOrder  Int     @default(0)
createdAt, updatedAt
```

---

### 3.5 Family CRM

#### `FamilyMember` (`family_members`)
```
id                 String    @id
userId             String
name               String
relationship       String     // legacy (NOT NULL)
relationshipTypeId String?     // FK CatalogItem
birthday           DateTime?
email              String?
phone              String?
notes              String?
createdAt, updatedAt, deletedAt
```

#### `TimeLog` (`time_logs`)
```
id             String    @id
userId         String
familyMemberId String?
activity       String
activityTypeId String?    // FK CatalogItem
duration       Int        // minutos
date           DateTime
notes          String?
createdAt, updatedAt, deletedAt
```

#### `Event` (`events`)
```
id             String           @id
userId         String
familyMemberId String?
title          String
description    String?
categoryId     String?           // FK CatalogItem
date           DateTime
location       String?
isRecurring    Boolean          @default(false)
recurrenceType RecurrenceType?   // YEARLY | MONTHLY | WEEKLY
createdAt, updatedAt, deletedAt
```

#### `Reminder` (`reminders`)
```
id          String    @id
userId      String
title       String
description String?
categoryId  String?    // FK CatalogItem
dueDate     DateTime
priority    Priority  @default(MEDIUM)   // LOW | MEDIUM | HIGH
completed   Boolean   @default(false)
createdAt, updatedAt, deletedAt
```

---

### 3.6 Shared

#### `Notification` (`notifications`) — solo descarga
```
id        String           @id
userId    String
type      NotificationType  // INFO | WARNING | ERROR | SUCCESS
title     String
message   String
read      Boolean          @default(false)
createdAt DateTime
```
> El cliente puede marcar `read = true` (push permitido en este campo); cualquier otro write lo hace el server.

#### `CatalogItem` (`catalog_items`)
```
id          String   @id
catalogType String                // ver §5
name        String
slug        String
description String?
parentId    String?               // self-relation
level       Int     @default(0)   // 0..3
isSystem    Boolean @default(false)   // true → userId NULL
userId      String?
icon        String?               // emoji o lucide-icon
color       String?               // hex
sortOrder   Int     @default(0)
metadata    Json?
isActive    Boolean @default(true)
createdAt, updatedAt
@@unique([catalogType, slug, userId])
```

---

### 3.7 Fiscal

#### `FiscalProfile` (`fiscal_profiles`) — 1-1 con User
```
id                String                       @id
userId            String                       @unique
regimes           TaxRegime[]                   // array Postgres → JSON array en JSON wire
rfc               String?
fiscalYear        Int                          @default(2026)
arrendamientoMode ArrendamientoDeductionMode?   // BLIND_35 | REAL_EXPENSES
createdAt, updatedAt
```

#### `FiscalIncome` (`fiscal_incomes`)
```
id            String              @id
userId        String
regime        TaxRegime
source        FiscalIncomeSource  @default(MANUAL)   // TRANSACTION | MANUAL | ONCHAIN
transactionId String?             @unique
description   String
grossAmount   Float
isrWithheld   Float               @default(0)
netAmount     Float
payerName     String?
payerRfc      String?
period        DateTime              // YYYY-MM-01
date          DateTime
createdAt, updatedAt
```

#### `FiscalDeduction` (`fiscal_deductions`)
```
id            String     @id
userId        String
categoryId    String       // FK CatalogItem (NOT NULL)
regime        TaxRegime?    // NULL = deducción personal (aplica a todos)
description   String
amount        Float
receiptNumber String?
payeeName     String?
payeeRfc      String?
period        DateTime
date          DateTime
createdAt, updatedAt
```

#### `FiscalIsrCalculation` (`fiscal_isr_calculations`) — read-only en cliente
```
id               String   @id
userId           String
period           DateTime    // YYYY-MM-01 o YYYY-01-01 anual
isAnnual         Boolean  @default(false)
totalIncome      Float
totalDeductions  Float
taxableBase      Float
lowerLimit       Float
surplus          Float
surplusRate      Float
surplusTax       Float
fixedFee         Float
grossIsr         Float
totalWithheld    Float
previousPayments Float    @default(0)
isrPayable       Float
isrInFavor       Float    @default(0)
createdAt, updatedAt
@@unique([userId, period, isAnnual])
```

---

### 3.8 OnChain (mostly read-only en cliente)

#### `OnchainWallet` (`onchain_wallets`)
```
id         String          @id
userId     String
address    String           // 0x...
label      String
network    OnchainNetwork  @default(ARBITRUM)   // ARBITRUM | ETHEREUM
isActive   Boolean         @default(true)
lastSyncAt DateTime?
createdAt, updatedAt
@@unique([userId, address, network])
```

#### `OnchainTransaction` (`onchain_transactions`) — read-only
```
id           String             @id
walletId     String
txHash       String
blockNumber  Int
timestamp    DateTime
type         OnchainTxType      @default(UNKNOWN)
status       OnchainTxStatus    @default(RAW)
dataSource   OnchainDataSource   // COVALENT | HYPERLIQUID | ARBISCAN
tokenSoldAddress, tokenSoldSymbol, tokenSoldAmount, tokenSoldPriceUSD : (string?, string?, float?, float?)
tokenBoughtAddress, tokenBoughtSymbol, tokenBoughtAmount, tokenBoughtPriceUSD : (string?, string?, float?, float?)
gasFeeETH, gasFeeUSD : float?
closedPnl Float?    // Hyperliquid
rawData   Json?
createdAt, updatedAt
@@unique([walletId, txHash])
```

> `OnchainTokenInventory` y `OnchainFiscalEvent` se calculan server-side; **no las repliques en SQLite** salvo que el endpoint /api/mobile/onchain/* las exponga como read-only (consultar con backend).

---

### 3.9 Sync (server-managed)

#### `SyncDevice` (`sync_devices`)
```
id                 String     @id     // ⚠️ UUID v4 generado por el cliente
userId             String
platform           String     // "android" | "ios"
deviceName         String?
appVersion         String?
userAgent          String?
currentTokenFamily String?    // rotación de refresh tokens
lastSyncAt         DateTime?
lastPushedAt       DateTime?
lastLoginAt        DateTime
revokedAt          DateTime?
createdAt, updatedAt
```

#### `SyncOperationLog` (`sync_operation_log`) — server only (idempotencia)
```
opId      String   @id     // idempotency key del cliente
deviceId  String
serverId  String?
appliedAt DateTime
```

---

## 4. Enums (lista exhaustiva)

```
Role                       = USER | ADMIN
WorkoutType                = GYM | SWIMMING | RUNNING | CYCLING
StrokeType                 = FREESTYLE | BACKSTROKE | BREASTSTROKE | BUTTERFLY | MIXED
TemplateDifficulty         = BEGINNER | INTERMEDIATE | ADVANCED
AccountType                = DEBIT_CARD | CASH | SAVINGS
AuditAction                = CREATE | UPDATE | DELETE
MealType                   = BREAKFAST | LUNCH | DINNER | SNACK
RecurrenceType             = YEARLY | MONTHLY | WEEKLY
Priority                   = LOW | MEDIUM | HIGH
NotificationType           = INFO | WARNING | ERROR | SUCCESS
AIProvider                 = GEMINI | OPENAI | CLAUDE | HUGGINGFACE | COVALENT | ARBISCAN
OnchainNetwork             = ARBITRUM | ETHEREUM
OnchainTxType              = SWAP | LP_ADD | LP_REMOVE | TRANSFER_IN | TRANSFER_OUT | APPROVAL | BRIDGE | UNKNOWN
OnchainTxStatus            = RAW | CLASSIFIED | FISCAL_PROCESSED | MANUALLY_OVERRIDDEN
FiscalMethod               = AVERAGE_COST
OnchainDataSource          = COVALENT | HYPERLIQUID | ARBISCAN
TaxRegime                  = R605_SUELDOS | R612_EMPRESARIAL | R607_ENAJENACION | R606_ARRENDAMIENTO | R614_INTERESES | R611_DIVIDENDOS
FiscalIncomeSource         = TRANSACTION | MANUAL | ONCHAIN
ArrendamientoDeductionMode = BLIND_35 | REAL_EXPENSES
```

---

## 5. Valores conocidos de `CatalogItem.catalogType`

Son los discriminadores que ya están sembrados en producción (`code/prisma/seeds/`):

| `catalogType` | Usado por | Sistema (`isSystem`) |
|---------------|-----------|----------------------|
| `transaction_type` | `Transaction.typeId` | Sí |
| `transaction_category` | `Transaction.categoryId` | Sí + user |
| `investment_type` | `Investment.typeId` | Sí |
| `budget_category` | `Budget.categoryId` | Sí + user |
| `exercise_type` | `Exercise.exerciseTypeId`, `WorkoutTemplateExercise.exerciseTypeId` | Sí |
| `muscle_group` | `Exercise.muscleGroupId`, `WorkoutTemplateExercise.muscleGroupId` | Sí |
| `equipment` | `Exercise.equipmentId`, `WorkoutTemplateExercise.equipmentId` | Sí |
| `family_relationship` | `FamilyMember.relationshipTypeId` | Sí |
| `time_log_activity` | `TimeLog.activityTypeId` | Sí |
| `event_category` | `Event.categoryId` | Sí + user |
| `reminder_category` | `Reminder.categoryId` | Sí + user |
| `fiscal_deduction_category` | `FiscalDeduction.categoryId` | Sí |

> Verificar valores exactos contra `code/prisma/seeds/*.ts` antes de hardcodear en el cliente.

---

## 6. Mapeo Prisma → SQLDelight (tipos)

| Prisma | PostgreSQL | SQLDelight (sqlite) | Kotlin |
|--------|------------|---------------------|--------|
| `String` | `text` | `TEXT NOT NULL` | `String` |
| `String?` | `text` nullable | `TEXT` | `String?` |
| `Int` | `int4` | `INTEGER NOT NULL` | `Long` (default) o `Int` con adapter |
| `Float` | `double precision` | `REAL NOT NULL` | `Double` |
| `Boolean` | `bool` | `INTEGER NOT NULL AS Boolean` (adapter) | `Boolean` |
| `DateTime` | `timestamp(3)` | `TEXT NOT NULL AS Instant` (adapter kotlinx-datetime) | `Instant` |
| `Json` | `jsonb` | `TEXT` (serializa con kotlinx.serialization) | `JsonElement` o data class |
| `String[]` | `text[]` | `TEXT` (JSON array) | `List<String>` |
| Enum (Prisma) | `text` (Postgres usa enum nativo) | `TEXT` con value adapter | `enum class` |

---

## 7. Recomendaciones de implementación SQLDelight

1. **Adaptadores comunes** (defínelos una sola vez en `shared/src/commonMain/sqldelight/.../adapters`):
   - `InstantAdapter` → ISO-8601 ↔ `kotlinx.datetime.Instant`
   - `StringListAdapter` → JSON array ↔ `List<String>`
   - `JsonAdapter` → `String` ↔ `JsonElement`
   - Un adapter por enum (o uno genérico con reflection limitada).

2. **No crees FKs declaradas en SQLite** para tablas que pueden recibir filas en orden arbitrario durante `pull` (ej. `Exercise` antes que `Workout`). En su lugar:
   - Aplica el batch en una transacción ordenada (parents → children).
   - O desactiva temporalmente `PRAGMA foreign_keys=OFF` durante el merge.

3. **Tombstones**: define una vista o índice por `(userId, deletedAt)` para construir rápido el "next push delta".

4. **Cursor de sync**: por tabla, guarda `MAX(updatedAt)` recibido del server. Envíalo como `since` en el próximo `pull`.

5. **Idempotencia de push**: cada operación lleva un `opId` (UUID generado en cliente). El server hace dedup contra `sync_operation_log`. Reintenta con el mismo `opId` si el request falla.

6. **Catálogo del sistema**: descárgalo con ETag desde `/api/mobile/catalog`. Guarda el ETag en preferencias y mándalo en `If-None-Match` para evitar transferir el payload completo.

7. **Aislamiento de usuario**: cada query SQLDelight debe filtrar por `userId = :currentUserId`. El backend ya lo refuerza, pero el cliente debe respetarlo si en algún momento se soporta multi-cuenta.

---

## 8. Endpoints relevantes (referencia rápida)

Estos contratos viven en `code/app/api/mobile/`. Detalles completos en `docs/mobile/BACKEND_IMPLEMENTATION.md`.

| Endpoint | Método | Propósito |
|----------|--------|-----------|
| `/api/mobile/auth/login` | POST | Devuelve `accessToken` (15 min) + `refreshToken` (30 d) + perfil |
| `/api/mobile/auth/refresh` | POST | Rota refresh token, devuelve nuevo access |
| `/api/mobile/auth/logout` | POST | Revoca el `SyncDevice` actual |
| `/api/mobile/auth/me` | GET | Perfil del user autenticado |
| `/api/mobile/sync/pull` | GET | Devuelve cambios server con `since=<timestamp>` y `tables[]` |
| `/api/mobile/sync/push` | POST | Aplica batch de cambios cliente con LWW + tombstones |
| `/api/mobile/catalog` | GET | Catálogos del sistema con ETag |

---

## 9. Cómo regenerar este documento

Cuando cambie el schema:
```bash
# Desde la raíz del repo
diff <(git show HEAD:code/prisma/schema.prisma) code/prisma/schema.prisma
```
Si hay cambios estructurales (nuevos modelos / enums / FKs), actualiza este archivo y bump la nota de "Última sincronización".

**Fuente canónica**: `code/prisma/schema.prisma` — siempre revisar ahí en caso de duda.
