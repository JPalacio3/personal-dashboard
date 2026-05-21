# Entidades de sincronización — Mobile ↔ Backend

> **Propósito**: spec única de las entidades que el cliente Android (KMM) recibe vía `POST /api/mobile/sync/pull` y envía vía `POST /api/mobile/sync/push`. Úsala como contrato cuando definas SQLDelight, DTOs Ktor y mapeos repo. Mantener este documento alineado con `code/lib/sync/entities.ts` y `code/prisma/schema.prisma`.
>
> **Última verificación**: 2026-05-20 — agregada `body_measurement` (M4-A).

---

## 0. Origen y flujo de datos

La sincronización móvil **se alimenta directamente de la base de datos PostgreSQL del dashboard** (contenedor `dashboard-postgres`, schema `public`, base `dashboard`). No hay un store intermedio: lo que hay en SQL es lo que el cliente Android va a recibir.

```
┌─────────────────────────┐
│  PostgreSQL 15          │  Tablas: workouts, exercises, …, reminders
│  (dashboard-postgres)   │  Soft-delete: deletedAt; cursor: updatedAt
└───────────┬─────────────┘
            │ Prisma Client (lib/db/prisma.ts)
            ▼
┌─────────────────────────┐
│  Next.js handler        │  /api/mobile/sync/pull → handlePull()
│  (nextjs-dashboard)     │  /api/mobile/sync/push → handlePush()
└───────────┬─────────────┘
            │ JSON sobre HTTPS (Cloudflare Tunnel)
            ▼
┌─────────────────────────┐
│  Android KMM client     │  Ktor → DTO → Mapper → Entity
│  (shared/)              │  → SQLDelight (SQLite local)
└─────────────────────────┘
```

**Reglas clave del flujo**:

- **Filtro por `userId`**: el handler aplica `userScoped` o resuelve el padre hasta el root user. El cliente nunca ve filas de otros usuarios.
- **Delta por `updatedAt`**: cada fila tiene `updatedAt` (auto-actualizado por Prisma) y `deletedAt` (soft-delete). El cursor del cliente es `(updatedAt, id)`.
- **Catálogo separado**: `catalog_items` no entra al pull/push de sync. Se hidrata vía `GET /api/mobile/catalog` con ETag (mucho más estático).
- **Tablas excluidas del sync MVP** (existen en la DB pero NO bajan al cliente): `audit_logs`, `sync_devices`, `sync_operation_log`, `workout_progress`, `workout_templates`, `workout_template_exercises`, `investments`, `transaction_audit`, `fiscal_*`, `onchain_*`, `users`, `accounts`, `sessions`, `verification_tokens`. Si alguna se necesita en una fase futura, agregar a `code/lib/sync/entities.ts` y replicar en este documento.
- **Verificación contra DB**: las 15 tablas listadas en §2 existen en producción con los índices `(userId, updatedAt)` y `(userId, deletedAt)` que el handler exige (verificado el 2026-05-02 contra `dashboard-postgres`).

---

## 1. Endpoints involucrados

| Endpoint | Método | Auth | Propósito |
|---|---|---|---|
| `/api/mobile/sync/pull` | POST | Bearer access JWT | Descarga deltas de las entidades pedidas desde un cursor. |
| `/api/mobile/sync/push` | POST | Bearer access JWT | Sube operaciones (`upsert` / `delete`) en batch. |
| `/api/mobile/catalog` | GET | Bearer access JWT | Cataloglos `CatalogItem` (tipos, categorías, equipos, etc.). Soporta `If-None-Match` (ETag → 304). |

### Request `pull`

```json
{
  "deviceId": "<uuid v4>",
  "since": 0,
  "entities": ["workout", "exercise", "exercise_set", "..."],
  "cursors": {
    "workout": { "updatedAt": 1714000000000, "id": "ckxxx" }
  },
  "pageSize": 500
}
```

### Response `pull`

```json
{
  "serverTime": 1714000000000,
  "entities": {
    "workout": {
      "upserts": [ /* filas completas (sin filtro de campos) */ ],
      "deletes": ["serverIdA", "serverIdB"],
      "nextCursor": { "updatedAt": 1714000000000, "id": "ckxxx" },
      "hasMore": false
    }
  }
}
```

> **Nota crítica**: el handler devuelve la fila completa de Prisma (`upserts`). Las fechas vienen como ISO string (`Date.toJSON()`), los `Float?` como `number | null`, los enums como string del nombre (p. ej. `"GYM"`). Mapéalos a `kotlinx.datetime.Instant` y enums Kotlin en el cliente.

### Request `push`

```json
{
  "deviceId": "<uuid v4>",
  "clientTime": 1714000000000,
  "operations": [
    {
      "opId": "<uuid v4 idempotente por op>",
      "entity": "workout",
      "op": "upsert",
      "localId": "<id local de SQLDelight>",
      "serverId": null,
      "parentRef": { "entity": "workout", "opId": "<opId del padre en este mismo push>" },
      "clientUpdatedAt": 1714000000000,
      "data": { /* campos según tabla, ver §3 */ }
    }
  ]
}
```

Reglas:
- `data` se **saniza** en el server (`userId`, `id`, `createdAt`, `updatedAt`, `deletedAt` se descartan). El server asigna `userId` automáticamente para entidades `userScoped`.
- Para entidades anidadas, el cliente debe pasar el `parentRef.opId` si el padre se está creando en el mismo push (server resuelve `localId → serverId` con `idMap`). Si el padre ya existe, basta con incluir el FK (`workoutId`, `mealId`, etc.) en `data`.
- `op="delete"` requiere `serverId` (los deletes locales sin serverId aún pueden descartarse en cliente).
- Operaciones se ordenan por `SyncEntityConfig.order` antes de aplicar (parents primero).
- Idempotencia: el server registra cada `opId` aplicado en `sync_operation_log`; reintentos devuelven `applied` con el `serverId` original.

### Response `push`

```json
{
  "serverTime": 1714000000000,
  "results": [
    {
      "opId": "...",
      "status": "applied" | "conflict" | "rejected",
      "serverId": "ckxxx",
      "serverUpdatedAt": 1714000000000,
      "reason": "server_newer" | "deleted_on_server" | "forbidden" | "missing_server_id" | "missing_<fk>" | "unknown_entity",
      "serverVersion": { /* fila completa cuando hay conflicto */ }
    }
  ]
}
```

---

## 2. Catálogo de entidades sincronizables

Todas las entidades incluyen `id`, `createdAt`, `updatedAt`, `deletedAt` (soft delete). El `deletedAt != null` aparece en `pull.deletes` y se trata como tombstone en cliente.

| # | `entity` (sync) | Tabla SQL | Modelo Prisma | Scope | Padre (FK) | Order |
|---|---|---|---|---|---|---|
| 1 | `workout` | `workouts` | `Workout` | userScoped | — | 1 |
| 2 | `cardio_session` | `cardio_sessions` | `CardioSession` | nested | `workout` (`workoutId`) | 2 |
| 3 | `exercise` | `exercises` | `Exercise` | nested | `workout` (`workoutId`) | 2 |
| 4 | `exercise_set` | `exercise_sets` | `ExerciseSet` | nested | `exercise` (`exerciseId`) | 3 |
| 5 | `meal` | `meals` | `Meal` | userScoped | — | 1 |
| 6 | `food_item` | `food_items` | `FoodItem` | nested | `meal` (`mealId`) | 2 |
| 7 | `nutrition_goal` | `nutrition_goals` | `NutritionGoal` | userScoped | — | 1 |
| 8 | `financial_account` | `financial_accounts` | `FinancialAccount` | userScoped | — | 1 |
| 9 | `credit_card` | `credit_cards` | `CreditCard` | userScoped | — | 1 |
| 10 | `transaction` | `transactions` | `Transaction` | userScoped | — | 2 |
| 11 | `budget` | `budgets` | `Budget` | userScoped | — | 1 |
| 12 | `family_member` | `family_members` | `FamilyMember` | userScoped | — | 1 |
| 13 | `time_log` | `time_logs` | `TimeLog` | userScoped | — | 2 |
| 14 | `event` | `events` | `Event` | userScoped | — | 2 |
| 15 | `reminder` | `reminders` | `Reminder` | userScoped | — | 1 |
| 16 | `body_measurement` | `body_measurements` | `BodyMeasurement` | userScoped | — | 1 |

**Regla de orden de pull para evitar FK rotas en cliente**: order asc → name asc. Aplica el mismo orden al ejecutar inserts batch en SQLDelight.

> **CatalogItem** (categorías, tipos, equipos, etc.) NO sincroniza vía `/sync/pull`. Se hidrata via `GET /api/mobile/catalog` con ETag. Las entidades que referencian catálogos guardan solo el FK string (`typeId`, `categoryId`, `exerciseTypeId`, etc.) — el cliente resuelve el display joining contra su tabla local de catálogo.

---

## 3. Schema por entidad

> **Convenciones**:
> - Tipos en columna **Tipo (TS/Prisma)** son los que viajan en el JSON (después de Prisma → JSON → JS).
> - Tipos en columna **SQLDelight (sugerido)** son los que conviene usar en `shared/src/commonMain/sqldelight/`.
> - `?` = nullable. `defaults` aplican solo en backend; el cliente debe enviar valores explícitos en push.
> - Enums viajan como strings.

### 3.1 `workout` → `workouts`

| Campo | Tipo (TS/Prisma) | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` (cuid) | `TEXT NOT NULL` (PK) | server-generado en create |
| `userId` | `string` | — (no exponer en cliente) | scope |
| `name` | `string` | `TEXT NOT NULL` | |
| `type` | `"GYM" \| "SWIMMING" \| "RUNNING" \| "CYCLING"` | `TEXT NOT NULL DEFAULT 'GYM'` | enum `WorkoutType` |
| `date` | `string` (ISO) | `INTEGER NOT NULL` (epoch ms) | default `now()` |
| `duration` | `number?` | `INTEGER` | minutos |
| `caloriesBurned` | `number?` | `REAL` | kcal |
| `notes` | `string?` | `TEXT` | |
| `createdAt` | `string` (ISO) | `INTEGER NOT NULL` | |
| `updatedAt` | `string` (ISO) | `INTEGER NOT NULL` | base del cursor |
| `deletedAt` | `string?` (ISO) | `INTEGER` | tombstone |

### 3.2 `cardio_session` → `cardio_sessions`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `workoutId` | `string` | `TEXT NOT NULL UNIQUE` | FK → `workouts.id`, **único 1:1** |
| `distance` | `number?` | `REAL` | metros (swimming) o km (run/cycle) |
| `distanceUnit` | `"m" \| "km"` | `TEXT NOT NULL DEFAULT 'km'` | |
| `pace` | `number?` | `REAL` | min/km |
| `avgSpeed` | `number?` | `REAL` | km/h |
| `maxSpeed` | `number?` | `REAL` | km/h |
| `elevationGain` | `number?` | `REAL` | metros |
| `avgHeartRate` | `number?` | `INTEGER` | bpm |
| `laps` | `number?` | `INTEGER` | swimming |
| `poolSize` | `number?` | `INTEGER` | 25 / 50 m |
| `strokeType` | `"FREESTYLE" \| "BACKSTROKE" \| "BREASTSTROKE" \| "BUTTERFLY" \| "MIXED" \| null` | `TEXT` | enum `StrokeType` |
| `createdAt` / `updatedAt` / `deletedAt` | igual que workout | | |

### 3.3 `exercise` → `exercises`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `workoutId` | `string` | `TEXT NOT NULL` | FK |
| `name` | `string?` | `TEXT` | **legacy**, nullable durante transición a catalog |
| `exerciseTypeId` | `string?` | `TEXT` | FK → catalog (`exercise_type`) |
| `muscleGroupId` | `string?` | `TEXT` | FK → catalog (`muscle_group`) |
| `equipmentId` | `string?` | `TEXT` | FK → catalog (`equipment`) |
| `sets` | `number` | `INTEGER NOT NULL` | |
| `reps` | `number` | `INTEGER NOT NULL` | |
| `weight` | `number?` | `REAL` | kg/lbs |
| `weightUnit` | `"kg" \| "lbs"` | `TEXT NOT NULL DEFAULT 'kg'` | |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

> **Regla UI**: si `exerciseTypeId` está presente, usar el catálogo para mostrar nombre. Si no, fallback a `name`.

### 3.4 `exercise_set` → `exercise_sets`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `exerciseId` | `string` | `TEXT NOT NULL` | FK |
| `setNumber` | `number` | `INTEGER NOT NULL` | 1-based |
| `reps` | `number` | `INTEGER NOT NULL` | |
| `weight` | `number?` | `REAL` | |
| `completed` | `boolean` | `INTEGER NOT NULL DEFAULT 1` | 0/1 |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.5 `meal` → `meals`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `name` | `string` | `TEXT NOT NULL` | |
| `mealType` | `"BREAKFAST" \| "LUNCH" \| "DINNER" \| "SNACK"` | `TEXT NOT NULL` | enum `MealType` |
| `date` | `string` (ISO) | `INTEGER NOT NULL` | |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.6 `food_item` → `food_items`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `mealId` | `string` | `TEXT NOT NULL` | FK |
| `name` | `string` | `TEXT NOT NULL` | |
| `quantity` | `number` | `REAL NOT NULL` | |
| `unit` | `string` | `TEXT NOT NULL` | "g", "ml", "oz", "cup"… |
| `calories` | `number?` | `REAL` | |
| `protein` | `number?` | `REAL` | g |
| `carbs` | `number?` | `REAL` | g |
| `fats` | `number?` | `REAL` | g |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.7 `nutrition_goal` → `nutrition_goals`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `calories` | `number` | `REAL NOT NULL` | |
| `protein` | `number` | `REAL NOT NULL` | g |
| `carbs` | `number` | `REAL NOT NULL` | g |
| `fats` | `number` | `REAL NOT NULL` | g |
| `date` | `string` (ISO) | `INTEGER NOT NULL UNIQUE` | **único** |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.8 `financial_account` → `financial_accounts`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `accountType` | `"DEBIT_CARD" \| "CASH" \| "SAVINGS"` | `TEXT NOT NULL` | enum `AccountType` |
| `name` | `string` | `TEXT NOT NULL` | |
| `balance` | `number` | `REAL NOT NULL DEFAULT 0` | |
| `currency` | `string` | `TEXT NOT NULL DEFAULT 'MXN'` | |
| `icon` | `string?` | `TEXT` | |
| `color` | `string?` | `TEXT` | hex |
| `sortOrder` | `number` | `INTEGER NOT NULL DEFAULT 0` | |
| `isActive` | `boolean` | `INTEGER NOT NULL DEFAULT 1` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.9 `credit_card` → `credit_cards`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `name` | `string` | `TEXT NOT NULL` | |
| `creditLimit` | `number` | `REAL NOT NULL` | |
| `currentBalance` | `number` | `REAL NOT NULL DEFAULT 0` | |
| `annualInterestRate` | `number` | `REAL NOT NULL` | % anual |
| `cutoffDay` | `number` | `INTEGER NOT NULL` | 1-31 |
| `paymentDay` | `number` | `INTEGER NOT NULL` | 1-31 |
| `icon` | `string?` | `TEXT` | |
| `color` | `string?` | `TEXT` | hex |
| `sortOrder` | `number` | `INTEGER NOT NULL DEFAULT 0` | |
| `isActive` | `boolean` | `INTEGER NOT NULL DEFAULT 1` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.10 `transaction` → `transactions`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `type` | `string?` | `TEXT` | **legacy** `'income' \| 'expense'` |
| `category` | `string?` | `TEXT` | **legacy** |
| `typeId` | `string?` | `TEXT` | FK → catalog (`transaction_type`) |
| `categoryId` | `string?` | `TEXT` | FK → catalog (`transaction_category`) |
| `amount` | `number` | `REAL NOT NULL` | |
| `currency` | `"MXN" \| "USD"` | `TEXT NOT NULL DEFAULT 'MXN'` | |
| `description` | `string?` | `TEXT` | |
| `date` | `string` (ISO) | `INTEGER NOT NULL` | |
| `fromAccountId` | `string?` | `TEXT` | FK → `financial_accounts.id` |
| `creditCardId` | `string?` | `TEXT` | FK → `credit_cards.id` |
| `toAccountId` | `string?` | `TEXT` | referencia lógica para transfers |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.11 `budget` → `budgets`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `category` | `string?` | `TEXT` | **legacy** |
| `categoryId` | `string?` | `TEXT` | FK → catalog (`budget_category`) |
| `limit` | `number` | `REAL NOT NULL` | |
| `month` | `string` (ISO YYYY-MM-01) | `INTEGER NOT NULL` | |
| `spent` | `number` | `REAL NOT NULL DEFAULT 0` | calculado por backend |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

> **Constraint server**: `unique(userId, category, month)` — si el cliente cambia categoría/mes a uno existente, push devolverá `rejected` con error de Prisma. Validar antes en cliente.

### 3.12 `family_member` → `family_members`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `name` | `string` | `TEXT NOT NULL` | |
| `relationship` | `string` | `TEXT NOT NULL` | **legacy** |
| `relationshipTypeId` | `string?` | `TEXT` | FK → catalog (`family_relationship`) |
| `birthday` | `string?` (ISO) | `INTEGER` | |
| `email` | `string?` | `TEXT` | |
| `phone` | `string?` | `TEXT` | |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.13 `time_log` → `time_logs`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `familyMemberId` | `string?` | `TEXT` | FK → `family_members.id` (SET NULL on delete) |
| `activity` | `string` | `TEXT NOT NULL` | |
| `activityTypeId` | `string?` | `TEXT` | FK → catalog (`activity_type`) |
| `duration` | `number` | `INTEGER NOT NULL` | minutos |
| `date` | `string` (ISO) | `INTEGER NOT NULL` | |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.14 `event` → `events`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `familyMemberId` | `string?` | `TEXT` | FK |
| `title` | `string` | `TEXT NOT NULL` | |
| `description` | `string?` | `TEXT` | |
| `categoryId` | `string?` | `TEXT` | FK → catalog (`event_category`) |
| `date` | `string` (ISO) | `INTEGER NOT NULL` | |
| `location` | `string?` | `TEXT` | |
| `isRecurring` | `boolean` | `INTEGER NOT NULL DEFAULT 0` | |
| `recurrenceType` | `"YEARLY" \| "MONTHLY" \| "WEEKLY" \| null` | `TEXT` | enum `RecurrenceType` |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.15 `reminder` → `reminders`

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `title` | `string` | `TEXT NOT NULL` | |
| `description` | `string?` | `TEXT` | |
| `categoryId` | `string?` | `TEXT` | FK → catalog (`reminder_category`) |
| `dueDate` | `string` (ISO) | `INTEGER NOT NULL` | |
| `priority` | `"LOW" \| "MEDIUM" \| "HIGH"` | `TEXT NOT NULL DEFAULT 'MEDIUM'` | enum `Priority` |
| `completed` | `boolean` | `INTEGER NOT NULL DEFAULT 0` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

### 3.16 `body_measurement` → `body_measurements`

Snapshot periódico de medidas corporales. Soft delete habilitado (`deletedAt`). Todos los campos métricos son nullable — el cliente puede subir solo peso, o peso + RHR, etc.

| Campo | Tipo | SQLDelight | Notas |
|---|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) | |
| `userId` | — | — | scope |
| `date` | `string` (ISO) | `INTEGER NOT NULL` | día de la medición |
| `weightKg` | `number?` | `REAL` | kg |
| `bodyFatPercent` | `number?` | `REAL` | 0..100 |
| `waistCm` | `number?` | `REAL` | cm |
| `hipCm` | `number?` | `REAL` | cm |
| `chestCm` | `number?` | `REAL` | cm |
| `armCm` | `number?` | `REAL` | cm |
| `thighCm` | `number?` | `REAL` | cm |
| `neckCm` | `number?` | `REAL` | cm |
| `restingHeartRate` | `number?` | `INTEGER` | bpm |
| `notes` | `string?` | `TEXT` | |
| `createdAt` / `updatedAt` / `deletedAt` | | | |

---

## 4. Catálogos (`/api/mobile/catalog`)

Tabla local sugerida `catalog_items`:

| Campo | Tipo | SQLDelight |
|---|---|---|
| `id` | `string` | `TEXT NOT NULL` (PK) |
| `catalogType` | `string` | `TEXT NOT NULL` |
| `name` | `string` | `TEXT NOT NULL` |
| `slug` | `string` | `TEXT NOT NULL` |
| `description` | `string?` | `TEXT` |
| `parentId` | `string?` | `TEXT` |
| `level` | `number` | `INTEGER NOT NULL DEFAULT 0` |
| `isSystem` | `boolean` | `INTEGER NOT NULL` |
| `userId` | `string?` | `TEXT` |
| `icon` | `string?` | `TEXT` |
| `color` | `string?` | `TEXT` |
| `sortOrder` | `number` | `INTEGER NOT NULL DEFAULT 0` |
| `metadata` | `Json?` | `TEXT` (serializado) |
| `isActive` | `boolean` | `INTEGER NOT NULL DEFAULT 1` |
| `updatedAt` | ISO | `INTEGER NOT NULL` |

### `catalogType` conocidos (relación con FKs en §3)

| `catalogType` | Usado por |
|---|---|
| `transaction_type` | `transaction.typeId` |
| `transaction_category` | `transaction.categoryId` |
| `budget_category` | `budget.categoryId` |
| `investment_type` | (módulo investments — no en sync MVP) |
| `exercise_type` | `exercise.exerciseTypeId` |
| `muscle_group` | `exercise.muscleGroupId` |
| `equipment` | `exercise.equipmentId` |
| `family_relationship` | `family_member.relationshipTypeId` |
| `activity_type` | `time_log.activityTypeId` |
| `event_category` | `event.categoryId` |
| `reminder_category` | `reminder.categoryId` |

> **Estrategia cache**: guardar el ETag del último GET catálogo en preferencias. En cada `bootstrap` o `sync`, mandar `If-None-Match: <etag>`. Si responde 304 saltarse la descarga.

---

## 5. Distribución en la app Android (KMM)

### 5.1 Capa de datos compartida (`shared/`)

1. **SQLDelight schemas** (`shared/src/commonMain/sqldelight/uk/malacaran8n/dashboard/db/`):
   - 1 archivo `.sq` por entidad (15 sync + `catalog_items` + `sync_meta` + `sync_outbox`).
   - Cada `.sq` define la tabla, queries `selectAll`, `selectById`, `selectChangedSince(updatedAt)`, `upsert`, `softDelete`, `purgeTombstones`.
   - PK siempre `TEXT NOT NULL`. Generar IDs locales con `Uuid().toString()` antes del primer push (cuando server asigna `serverId`, swap atómico).

2. **DTOs Ktor** (`shared/src/commonMain/kotlin/.../data/remote/dto/`):
   - 1 `@Serializable data class` por entidad usando los nombres y tipos del JSON tal cual (camelCase, ISO strings).
   - Mappers `Dto → Entity` y `Entity → Dto` colocados junto al DTO.

3. **Repositorios** (`shared/src/commonMain/kotlin/.../data/repository/`):
   - 1 repo por módulo de dominio (gym, nutrition, finance, family).
   - Cada repo expone `Flow<List<Entity>>` para UI y delega `pull/push` al `SyncEngine`.

4. **SyncEngine** (`shared/src/commonMain/kotlin/.../data/sync/`):
   - Mantiene cursores en tabla `sync_meta(entity TEXT PK, last_updated_at INTEGER, last_id TEXT)`.
   - Mantiene outbox en `sync_outbox(opId TEXT PK, entity TEXT, op TEXT, localId TEXT, serverId TEXT, parent_op_id TEXT, client_updated_at INTEGER, payload TEXT)`.
   - Orden de pull/push: por `SYNC_ENTITY_ORDER` (definido en `entities.ts` y replicado como `Constants.kt`).

### 5.2 Constantes a duplicar en cliente

```kotlin
// shared/src/commonMain/kotlin/.../data/sync/SyncEntities.kt
object SyncEntities {
    const val WORKOUT = "workout"
    const val CARDIO_SESSION = "cardio_session"
    const val EXERCISE = "exercise"
    const val EXERCISE_SET = "exercise_set"
    const val MEAL = "meal"
    const val FOOD_ITEM = "food_item"
    const val NUTRITION_GOAL = "nutrition_goal"
    const val FINANCIAL_ACCOUNT = "financial_account"
    const val CREDIT_CARD = "credit_card"
    const val TRANSACTION = "transaction"
    const val BUDGET = "budget"
    const val FAMILY_MEMBER = "family_member"
    const val TIME_LOG = "time_log"
    const val EVENT = "event"
    const val REMINDER = "reminder"
    const val BODY_MEASUREMENT = "body_measurement"

    // Pull/push en este orden
    val ORDERED = listOf(
        WORKOUT, MEAL, NUTRITION_GOAL, FINANCIAL_ACCOUNT, CREDIT_CARD,
        BUDGET, FAMILY_MEMBER, REMINDER, BODY_MEASUREMENT,            // order=1
        CARDIO_SESSION, EXERCISE, FOOD_ITEM, TRANSACTION,
        TIME_LOG, EVENT,                                              // order=2
        EXERCISE_SET                                                  // order=3
    )
}
```

### 5.3 Reglas de mapeo de tipos

| JSON | Kotlin (DTO) | SQLDelight | Entity (Kotlin) |
|---|---|---|---|
| `string` (cuid/uuid) | `String` | `TEXT` | `String` |
| `string` (ISO datetime) | `String` (parse a `Instant`) | `INTEGER` (epoch ms) | `kotlinx.datetime.Instant` |
| `number` (int) | `Long` | `INTEGER` | `Long` |
| `number` (float) | `Double` | `REAL` | `Double` |
| `boolean` | `Boolean` | `INTEGER` (0/1) | `Boolean` |
| `string` (enum) | `String` (validar) | `TEXT` | enum class Kotlin |
| `null` | `null` | `NULL` permitido | `T?` |

### 5.4 Conflictos esperables y manejo en UI

| `reason` | Significa | UI sugerida |
|---|---|---|
| `server_newer` | Otro device editó después | Mostrar diff y elegir; default = aceptar server |
| `deleted_on_server` | Borrado en otro device | Eliminar local sin warning |
| `forbidden` | Server detectó scope mismatch | Bug: log y borrar local; reportar a backend |
| `missing_<fk>` | Push sin parent resuelto | Bug del cliente: parent no se pushó antes |
| `rejected` (otros) | Validación / unique constraint | Mostrar toast y revertir local |

---

## 6. Checklist de implementación móvil

- [ ] Crear los 16 archivos `.sq` con el schema de §3 (incluir índices `(updatedAt)` y `(deletedAt)` por entidad).
- [ ] Crear `catalog_items.sq` y tabla `catalog_meta(etag TEXT, fetched_at INTEGER)`.
- [ ] Crear `sync_meta.sq` y `sync_outbox.sq`.
- [ ] Generar 16 DTOs `@Serializable` (15 entidades + `CatalogItemDto`).
- [ ] Generar mappers DTO ↔ Entity ↔ Domain.
- [ ] Implementar `SyncEngine.pull(entities: List<String>)` recorriendo `ORDERED`.
- [ ] Implementar `SyncEngine.push()` que drena outbox respetando `parentRef.opId`.
- [ ] Tests de mapeo: serializar un fixture JSON real de cada entidad y comprobar round-trip.
- [ ] Test de orden: insertar `exercise_set` antes de su `exercise` debe fallar; aplicarlos en orden = OK.

---

## 7. Referencias

- `code/lib/sync/entities.ts` — fuente de verdad del registro de entidades.
- `code/lib/sync/pull-handler.ts` — semántica de cursor y deltas.
- `code/lib/sync/push-handler.ts` — semántica de conflict resolution e idempotencia.
- `code/lib/validations/mobile-sync.ts` — Zod schemas de los requests.
- `code/prisma/schema.prisma` — definición de los modelos.
- `docs/mobile/BACKEND_IMPLEMENTATION.md` — diseño general del backend móvil.
- `docs/mobile/ANDROID_IMPLEMENTATION.md` — guía de implementación de la app KMM.

---

**Mantenimiento**: cualquier cambio en `schema.prisma` que afecte una entidad listada aquí debe reflejarse en este documento en el mismo PR. Si se agrega una entidad sincronizable nueva, registrarla también en `entities.ts` con su `order` y `parentRef` correctos.
