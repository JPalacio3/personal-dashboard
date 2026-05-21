# BACKEND_SCHEMA.md — Contrato Backend ↔ App móvil

> **Audiencia**: desarrollador(a) de la app Android / KMM que va a consumir el backend del Personal Dashboard.
> **Fuente de verdad (canónica)**: `code/prisma/schema.prisma` (PostgreSQL 15, Prisma 5.22.0). Si hay discrepancia, **gana `schema.prisma`**.
> **Última sincronización**: 2026-05-14 — schema vivo con 31 migrations aplicadas y 56 tablas.
>
> Este documento consolida (1) el contrato HTTP (`/api/mobile/*`), (2) el modelo de auth/JWT, (3) el modelo de sincronización LWW + tombstones, y (4) el schema de datos completo. Para guías de implementación móvil (KMM/SQLDelight) ver [`SYNC_ENTITIES.md`](./SYNC_ENTITIES.md) y [`ANDROID_IMPLEMENTATION.md`](./ANDROID_IMPLEMENTATION.md). Para guía de implementación del backend ver [`BACKEND_IMPLEMENTATION.md`](./BACKEND_IMPLEMENTATION.md).

---

## Índice

- [1. Reglas globales](#1-reglas-globales)
- [2. Autenticación (`/api/mobile/auth/*`)](#2-autenticación-apimobileauth)
- [3. Sincronización (`/api/mobile/sync/*`)](#3-sincronización-apimobilesync)
- [4. Catálogo (`/api/mobile/catalog`)](#4-catálogo-apimobilecatalog)
- [5. Entidades sincronizables (resumen)](#5-entidades-sincronizables-resumen)
- [6. Schema de datos](#6-schema-de-datos)
- [7. Enums](#7-enums)
- [8. `CatalogItem.catalogType` conocidos](#8-catalogitemcatalogtype-conocidos)
- [9. Tablas server-only / no sincronizables](#9-tablas-server-only--no-sincronizables)
- [10. Variables de entorno relevantes](#10-variables-de-entorno-relevantes)
- [11. Códigos de error y manejo en cliente](#11-códigos-de-error-y-manejo-en-cliente)
- [12. Cómo regenerar este documento](#12-cómo-regenerar-este-documento)

---

## 1. Reglas globales

### 1.1 Base URL y transporte

| Entorno | Base URL | Notas |
|---------|----------|-------|
| Producción | `https://dashboard.malacaran8n.uk` | Cloudflare Tunnel → Docker `nextjs-dashboard:3003` |
| Dev local | `http://localhost:3000` | `npm run dev` desde `code/` |
| Docker local (prod-like) | `http://localhost:3003` | `make prod` |

- Todo el tráfico es JSON sobre HTTPS (en producción).
- `Content-Type: application/json` en todos los `POST` (excepto preflight).
- El backend implementa `OPTIONS` (CORS preflight) en todas las rutas `/api/mobile/*` — headers CORS reales se inyectan en `next.config.ts`.

### 1.2 Tipos primarios

- **IDs**: `String` (cuid, ~25 chars) generado en el backend. **Excepción**: `SyncDevice.id` es **UUID v4 generado por el cliente**.
- **Timestamps**: ISO-8601 UTC en wire (`"2026-05-14T14:32:01.123Z"`). En requests numéricos (`since`, `clientUpdatedAt`, etc.) viaja como **epoch ms** (`number`).
- **Decimales**: `Float` Prisma → `number` JSON (`Double` en Kotlin). **Int** → `number` (entero). **Boolean** → `boolean`. **Json** → objeto/arr JSON. **String[]** (Postgres array) → `string[]`.
- **Enums**: viajan como **string del valor del enum** (ej. `"GYM"`, no `0`).
- **Null vs missing**: el backend devuelve `null` para campos nullable vacíos. En `push`, omitir un campo deja el valor previo intacto; enviar `null` lo borra.

### 1.3 Aislamiento de usuario

- El backend filtra **todo** por `userId` derivado del JWT. El cliente nunca recibe filas de otros usuarios.
- En `push`, los campos `userId`, `id`, `createdAt`, `updatedAt`, `deletedAt` son **sanitizados** (ignorados si vienen). El server los asigna.

### 1.4 Naming

- Tablas PostgreSQL: **snake_case** (`workout_templates`).
- Campos Prisma / JSON wire: **camelCase** (`exerciseTypeId`).
- Algunos campos tienen `@map` a snake_case en DB pero **viajan como camelCase** en JSON.

### 1.5 Soft delete + LWW

Toda tabla sincronizable cumple:
- `userId: string` (cuando aplica, ver `userScoped` en §5).
- `createdAt`, `updatedAt` ISO string (siempre).
- `deletedAt: string | null` = tombstone (soft delete).
- Resolución de conflictos: **last-write-wins** por `updatedAt`.
- Catálogos, audit logs y estado server-only **NO** entran en sync (ver §9).

---

## 2. Autenticación (`/api/mobile/auth/*`)

JWT móvil con audience separada de NextAuth (web). Un token web nunca se acepta como sesión móvil y viceversa.

- **Algoritmo**: HS256. Secret = HMAC(`NEXTAUTH_SECRET` + `":"` + `MOBILE_JWT_SALT`).
- **Access token**: 15 min, audience `"mobile-access"`.
- **Refresh token**: 60 días, audience `"mobile-refresh"`. Rotación con detección de reuso.
- **Issuer**: `"dashboard-mobile"`.
- **Header**: `Authorization: Bearer <accessToken>` en cada request a `/api/mobile/*` (excepto `login` y `refresh`).

### 2.1 `POST /api/mobile/auth/login`

**Auth**: ninguna (es la puerta de entrada).

**Request**:
```json
{
  "email": "user@example.com",
  "password": "********",
  "deviceId": "uuid-v4-generado-por-cliente",
  "deviceName": "Pixel 8 Pro",
  "platform": "android",
  "appVersion": "1.0.0",
  "userAgent": "Dashboard/1.0.0 Android/14"
}
```

- `email`: requerido, email válido.
- `password`: requerido, ≥1 char.
- `deviceId`: **UUID v4 generado por el cliente y persistido** (sobrevive logins). Se reusa entre logins del mismo device.
- `platform`: `"android" | "ios"`.
- `appVersion`: ≤20 chars.
- `deviceName`, `userAgent`: opcionales.

**Response 200**:
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "accessTokenExpiresAt": 1715000000000,
  "refreshTokenExpiresAt": 1720000000000,
  "user": { "id": "ckxxx", "email": "...", "name": "...", "role": "USER" },
  "device": { "id": "uuid", "registeredAt": 1715000000000 }
}
```

**Errores**:
- `400 Invalid JSON` / `Validation failed` — body malformado o campos inválidos.
- `401 Invalid credentials` — email no existe o password incorrecto.
- `403 Email not verified` — solo en producción, si el user no verificó email.

### 2.2 `POST /api/mobile/auth/refresh`

**Auth**: ninguna (usa refresh token en body).

**Request**:
```json
{ "refreshToken": "eyJ..." }
```

**Response 200**:
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "accessTokenExpiresAt": 1715000000000,
  "refreshTokenExpiresAt": 1720000000000
}
```

- Rota el `tokenFamily` en `SyncDevice`. El refresh token recibido **se invalida**; usar el nuevo.
- **Detección de reuso**: si llega un refresh token con `tokenFamily` antiguo, el server **revoca el device** (`revokedAt = now()`) y obliga a re-login.

**Errores**:
- `400 Invalid request` — body inválido.
- `401 Invalid refresh token` — firma/expiración inválida.
- `401 Device not found or revoked` — `SyncDevice` no existe, fue revocado, o el user del token no coincide.
- `401 Refresh token reuse detected. Please log in again.` — reuse detection; el device queda revocado.

### 2.3 `GET /api/mobile/auth/me`

**Auth**: `Bearer <accessToken>`.

**Response 200**:
```json
{
  "user": {
    "id": "ckxxx",
    "email": "...",
    "name": "...",
    "role": "USER",
    "image": null
  }
}
```

### 2.4 `POST /api/mobile/auth/logout`

**Auth**: `Bearer <accessToken>`.

**Body**: vacío.

**Response 200**: `{ "success": true }`

Marca el `SyncDevice` como `revokedAt = now()` y limpia `currentTokenFamily`. Todos los refresh tokens emitidos para este device dejan de funcionar.

### 2.5 Manejo de tokens en el cliente

1. Guardar `accessToken`, `refreshToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt` en almacenamiento seguro (EncryptedSharedPreferences en Android).
2. Antes de cada request, comparar `now() + 30s > accessTokenExpiresAt` → llamar `refresh` primero.
3. Si una request devuelve `401 unauthorized`, intentar `refresh` una vez. Si `refresh` también falla → borrar tokens y forzar re-login.

---

## 3. Sincronización (`/api/mobile/sync/*`)

Modelo: **delta sync por entidad** con cursor `(updatedAt, id)`, tombstones para deletes, y batch idempotente para push.

### 3.1 `POST /api/mobile/sync/pull`

**Auth**: `Bearer <accessToken>`.

**Request**:
```json
{
  "deviceId": "uuid-v4",
  "since": 0,
  "entities": ["workout", "exercise", "exercise_set", "meal", "food_item"],
  "cursors": {
    "workout":  { "updatedAt": 1714000000000, "id": "ckxxx" },
    "exercise": { "updatedAt": 1714000000000, "id": "ckyyy" }
  },
  "pageSize": 500
}
```

- `deviceId`: **debe coincidir** con el `deviceId` del JWT, si no → `403 Device mismatch`.
- `since`: epoch ms del último pull (fallback si una entidad no tiene cursor).
- `entities`: lista de nombres de entidad (ver §5). El server ignora entidades desconocidas.
- `cursors`: opcional. Cursor por entidad — preferido sobre `since`.
- `pageSize`: 1..1000, default 500.

**Response 200**:
```json
{
  "serverTime": 1715000000000,
  "entities": {
    "workout": {
      "upserts": [ { "id": "ckxxx", "userId": "...", "name": "...", "type": "GYM", ... } ],
      "deletes": ["ckaaa", "ckbbb"],
      "nextCursor": { "updatedAt": 1715000000000, "id": "ckzzz" },
      "hasMore": false
    },
    "exercise": { ... }
  }
}
```

- `upserts`: filas completas tal como salen de Prisma (campos serializados directamente).
- `deletes`: lista de `id` (server IDs) cuyo `deletedAt` se actualizó después del `since`. Aplica como hard-delete en el cliente o conserva tombstone.
- `nextCursor`: cursor para el siguiente pull de esa entidad. `null` si no hay filas.
- `hasMore`: `true` si quedan más páginas; el cliente debe re-pull con el `nextCursor`.

Reglas:
- Las entidades anidadas (`exercise`, `exercise_set`, etc.) resuelven el `userId` vía join con el padre — siempre se filtran al user del JWT.
- Aplicar el batch en orden de dependencia (parents antes que children) — ver `order` en §5.

### 3.2 `POST /api/mobile/sync/push`

**Auth**: `Bearer <accessToken>`.

**Request**:
```json
{
  "deviceId": "uuid-v4",
  "clientTime": 1715000000000,
  "operations": [
    {
      "opId": "uuid-v4-único-por-op",
      "entity": "workout",
      "op": "upsert",
      "localId": "local-id-en-sqldelight",
      "serverId": null,
      "clientUpdatedAt": 1715000000000,
      "data": {
        "name": "Leg day",
        "type": "GYM",
        "date": "2026-05-14T10:00:00.000Z",
        "duration": 60
      }
    },
    {
      "opId": "uuid-v4-otra-op",
      "entity": "exercise",
      "op": "upsert",
      "localId": "...",
      "serverId": null,
      "parentRef": { "entity": "workout", "opId": "uuid-de-la-op-anterior" },
      "clientUpdatedAt": 1715000000000,
      "data": { "sets": 4, "reps": 8, "weight": 100, "exerciseTypeId": "ckxxx" }
    }
  ]
}
```

- `deviceId`: debe coincidir con el JWT.
- `operations`: 1..500 ops por batch.
- `opId`: UUID v4 **único por operación** (idempotency key). El server hace dedup contra `SyncOperationLog`.
- `entity`: nombre de la entidad (ver §5).
- `op`: `"upsert"` | `"delete"`.
- `localId`: tu PK local en SQLDelight (no se persiste; sirve para el log).
- `serverId`: si ya tienes el `id` del server (porque la entidad existía), inclúyelo. `null` o ausente para creates.
- `parentRef`: para entidades nested, si el padre se está creando en el **mismo** push. El server resuelve `opId → serverId` y rellena el FK. Si el padre ya existe, basta con poner el FK en `data` (`workoutId`, `mealId`, etc.).
- `clientUpdatedAt`: epoch ms del último `updatedAt` local. Usado para LWW.
- `data`: campos a escribir. Los campos sanitizados (`id`, `userId`, `createdAt`, `updatedAt`, `deletedAt`) se descartan; el server los gestiona.

**Reglas de orden**:
- El server ordena las ops por `SyncEntityConfig.order` antes de aplicar (parents primero).
- Aún así, **el cliente debería emitir parents antes que children** dentro del mismo batch.

**Reglas para `op: "delete"`**:
- Requiere `serverId` no nulo (si no existe en el server, devuelve `applied` sin más).
- El server hace soft-delete (`deletedAt = now()`).

**Response 200**:
```json
{
  "serverTime": 1715000000000,
  "results": [
    {
      "opId": "uuid-v4",
      "status": "applied",
      "serverId": "ckxxx",
      "serverUpdatedAt": 1715000000000
    },
    {
      "opId": "uuid-v4-2",
      "status": "conflict",
      "reason": "server_newer",
      "serverVersion": { /* fila completa del server */ }
    },
    {
      "opId": "uuid-v4-3",
      "status": "rejected",
      "reason": "missing_workoutId"
    }
  ]
}
```

- `status`: `"applied"` | `"conflict"` | `"rejected"`.
- `reason` (cuando aplica):
  - `"server_newer"` — el `updatedAt` del server es posterior al `clientUpdatedAt`. Server gana.
  - `"deleted_on_server"` — la fila está soft-deleted en el server; el upsert se rechaza.
  - `"forbidden"` — el row no pertenece al user del JWT (bug del cliente).
  - `"missing_server_id"` — `op: "delete"` sin `serverId`.
  - `"missing_<fk>"` — entidad nested sin FK resuelto (parent no se incluyó ni se referenció).
  - `"unknown_entity"` — `entity` no reconocido.
- `serverVersion`: fila completa cuando hay conflict. El cliente decide cómo aplicar (UI de diff o auto-merge).

**Idempotencia**: si reenvías un batch con `opId` ya aplicado, el server devuelve `"applied"` con el `serverId` original sin re-escribir. Seguro reintentar todo el batch tras un timeout.

### 3.3 Errores HTTP del transporte

| Status | Causa |
|--------|-------|
| `400 Invalid request` | Body inválido contra Zod schema. Detalles en `error.details`. |
| `401 unauthorized` | Access token faltante, expirado o inválido. Llama `refresh`. |
| `403 Device mismatch` | El `deviceId` del body ≠ `deviceId` del JWT. |
| `500` | Error interno (revisar logs server). |

---

## 4. Catálogo (`/api/mobile/catalog`)

Endpoint dedicado para `CatalogItem` (categorías, tipos de ejercicio, equipamiento, etc.). **No usa el flujo de sync** porque es ~estático y conviene cachearlo con ETag.

### 4.1 `GET /api/mobile/catalog`

**Auth**: `Bearer <accessToken>`.

**Headers opcionales**:
- `If-None-Match: "<etag-guardado>"` — devuelve `304 Not Modified` si no hubo cambios.

**Response 200**:
```json
{
  "etag": "\"abc123def456\"",
  "items": [
    {
      "id": "ckxxx",
      "catalogType": "transaction_category",
      "name": "Restaurantes",
      "slug": "restaurants",
      "description": null,
      "parentId": "ckparent",
      "level": 1,
      "isSystem": true,
      "userId": null,
      "icon": "🍔",
      "color": "#FF5733",
      "sortOrder": 0,
      "metadata": null,
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

**Response 304**: sin body. ETag idéntico al guardado.

**Headers de respuesta**:
- `ETag: "<hash>"`
- `Cache-Control: private, no-cache`

Estrategia cliente:
1. Persistir `etag` y la lista en SQLDelight (tabla `catalog_items` + `catalog_meta`).
2. En cada bootstrap / sync, mandar `If-None-Match: <etag>`. Si responde `304`, no hacer nada.
3. Los items con `isSystem: false` son **del user actual**. Los `isSystem: true` con `userId: null` son globales (descargables por todos).

> Los `CatalogItem` per-user (`isSystem: false`) **no** se sincronizan vía `/sync/push` actualmente. Si la app necesita crearlos, abre una task — el endpoint todavía no existe.

---

## 5. Entidades sincronizables (resumen)

Todas usan `id` (cuid string PK), `createdAt`, `updatedAt`, `deletedAt`. Solo estas 15 viajan por `/sync/pull` y `/sync/push`:

| # | `entity` | Tabla SQL | Scope | Padre (FK) | Order |
|---|----------|-----------|-------|------------|-------|
| 1 | `workout` | `workouts` | userScoped | — | 1 |
| 2 | `cardio_session` | `cardio_sessions` | nested | `workout` (`workoutId`) | 2 |
| 3 | `exercise` | `exercises` | nested | `workout` (`workoutId`) | 2 |
| 4 | `exercise_set` | `exercise_sets` | nested | `exercise` (`exerciseId`) | 3 |
| 5 | `meal` | `meals` | userScoped | — | 1 |
| 6 | `food_item` | `food_items` | nested | `meal` (`mealId`) | 2 |
| 7 | `nutrition_goal` | `nutrition_goals` | userScoped | — | 1 |
| 8 | `financial_account` | `financial_accounts` | userScoped | — | 1 |
| 9 | `credit_card` | `credit_cards` | userScoped | — | 1 |
| 10 | `transaction` | `transactions` | userScoped | — | 2 |
| 11 | `budget` | `budgets` | userScoped | — | 1 |
| 12 | `family_member` | `family_members` | userScoped | — | 1 |
| 13 | `time_log` | `time_logs` | userScoped | — | 2 |
| 14 | `event` | `events` | userScoped | — | 2 |
| 15 | `reminder` | `reminders` | userScoped | — | 1 |

Orden de pull/push (asc por `order`, luego asc por nombre):
```
workout, meal, nutrition_goal, financial_account, credit_card, budget, family_member, reminder,   // order=1
cardio_session, exercise, food_item, transaction, time_log, event,                                 // order=2
exercise_set                                                                                       // order=3
```

> Detalle exhaustivo de campos por entidad sincronizable: ver [`SYNC_ENTITIES.md`](./SYNC_ENTITIES.md).

---

## 6. Schema de datos

> Esta sección es un mirror legible del modelo Prisma. Para queries directas, abrir `code/prisma/schema.prisma`.

### 6.1 Auth & User

#### `User` (`users`)

```
id                String   @id (cuid)
name              String?
email             String   @unique
emailVerified     DateTime?
password          String   // ❌ NO expuesto al cliente
image             String?
role              Role     @default(USER)            // USER | ADMIN
maxHeartRate      Int?                                // bpm; fallback 220-age o 190
restingHeartRate  Int?                                // bpm; default 60
heightCm          Float?
targetWeightKg    Float?
activeDietPlan    DietPlan @default(BALANCED)         // ver enum DietPlan
createdAt, updatedAt
```

Cliente solo ve: `id, email, name, role, image` vía `/auth/me`. El perfil cardio/composición está disponible **solo si se añade un endpoint dedicado** (no expuesto hoy).

#### `Profile` (`profiles`) — 1-1 con User

```
id, userId @unique, bio?, birthday?, phone?, country?, city?, timezone?
createdAt, updatedAt
```

> No sincronizable actualmente. Si se necesita, agregar a `entities.ts`.

### 6.2 Gym Training

#### `Workout` (`workouts`) — root

```
id, userId, name
type           WorkoutType @default(GYM)      // GYM | SWIMMING | RUNNING | CYCLING
date           DateTime
duration       Int?                            // minutos
caloriesBurned Float?
notes          String?
createdAt, updatedAt, deletedAt
```

#### `CardioSession` (`cardio_sessions`) — 1-1 con Workout (cuando type ≠ GYM)

```
id, workoutId @unique
distance       Float?           // m (swim) | km (run/cycle)
distanceUnit   String @default("km")     // "m" | "km"
pace, avgSpeed, maxSpeed, elevationGain Float?
avgHeartRate, maxHeartRate Int?           // bpm (maxHeartRate añadido para Z5/peaks)
laps           Int?
poolSize       Int?              // 25 | 50
strokeType     StrokeType?       // FREESTYLE | BACKSTROKE | BREASTSTROKE | BUTTERFLY | MIXED
gpsTrace       Json?             // [{lat, lng, elevation?, timestamp}, ...]  ← nuevo (C2)
createdAt, updatedAt, deletedAt
```

#### `CardioSplit` (`cardio_splits`) — hijos de CardioSession **[no sync MVP]**

```
id, sessionId, splitNumber, distance, duration, pace?, avgHeartRate?, elevationGain?
createdAt
```

> Generado server-side desde `gpsTrace` o form input. Se puede exponer vía sync si la app de móvil lo necesita visualizar.

#### `CardioHeartRateZone` (`cardio_heart_rate_zones`) — Z1..Z5 por sesión **[no sync MVP]**

```
id, sessionId, zone (1..5), durationSeconds, percentageInZone (0..100)
@@unique(sessionId, zone)
```

#### `Exercise` (`exercises`)

```
id, workoutId
name           String?          // legacy, en transición
exerciseTypeId String?           // FK CatalogItem (catalogType='exercise_type')
muscleGroupId  String?           // FK CatalogItem (catalogType='muscle_group')
equipmentId    String?           // FK CatalogItem (catalogType='equipment')
sets, reps     Int
weight         Float?
weightUnit     String @default("kg")    // "kg" | "lbs"
notes          String?
estimatedOneRm Float?            // 1RM denormalizado (kg) — para cards y stats rápidas
createdAt, updatedAt, deletedAt
```

#### `ExerciseSet` (`exercise_sets`)

```
id, exerciseId, setNumber (1-based), reps, weight?, completed Boolean @default(true), notes?
createdAt, updatedAt, deletedAt
```

#### `WorkoutProgress` (`workout_progress`) **[no sync MVP]**

```
id, exerciseId, date, sets, reps, weight, volume (sets*reps*weight)
createdAt, updatedAt, deletedAt
```

#### `OneRmRecord` (`one_rm_records`) **[no sync MVP]**

```
id, userId, exerciseTypeId (FK CatalogItem), value (kg), formula ("EPLEY"|"BRZYCKI"|"LOMBARDI")
achievedAt, sourceExerciseId? (FK Exercise, SET NULL)
createdAt
```

> Historial de PRs de 1RM. Generado server-side cuando `Exercise.estimatedOneRm` supera el récord previo.

#### `WorkoutStreak` (`workout_streaks`) — 1 fila por user **[no sync MVP, read-only]**

```
id, userId @unique
currentStreak, longestStreak Int @default(0)
lastWorkoutDate DateTime?     // UTC midnight del día local del último workout
updatedAt
```

#### `WorkoutTemplate` (`workout_templates`)

```
id, userId? (NULL = público), name, description?
type        WorkoutType @default(GYM)
isPublic    Boolean    @default(false)
difficulty  TemplateDifficulty?       // BEGINNER | INTERMEDIATE | ADVANCED
tags        String[]   @default([])
createdAt, updatedAt
```

#### `WorkoutTemplateExercise` (`workout_template_exercises`)

```
id, templateId
exerciseTypeId?, muscleGroupId?, equipmentId?
sets, reps Int
weight Float?, weightUnit String @default("kg")
notes?, sortOrder Int @default(0)
createdAt, updatedAt
```

#### `CardioTemplateTarget` (`cardio_template_targets`) — 1-1 con WorkoutTemplate

```
id, templateId @unique
duration?, distance?, distanceUnit?
caloriesBurned?, avgHeartRate?
laps?, poolSize?, strokeType?
pace?, elevationGain?
avgSpeed?, maxSpeed?
createdAt, updatedAt
```

> Templates **no entran al sync MVP** (la web es la única que los edita). Si la app quiere consumirlos, agregar a `entities.ts` o exponer endpoints read-only dedicados.

### 6.3 Finance

#### `FinancialAccount` (`financial_accounts`)

```
id, userId
accountType AccountType        // DEBIT_CARD | CASH | SAVINGS
name, balance Float @default(0)
currency String @default("MXN")
icon?, color?
sortOrder Int @default(0)
isActive  Boolean @default(true)
createdAt, updatedAt, deletedAt
```

#### `CreditCard` (`credit_cards`)

```
id, userId
name, creditLimit Float, currentBalance Float @default(0)
annualInterestRate Float
cutoffDay Int (1-31), paymentDay Int (1-31)
icon?, color?
sortOrder Int @default(0)
isActive  Boolean @default(true)

// A4 (CC payment optimizer)
minimumPaymentRate   Float @default(0.05)    // fracción del statement balance
lastStatementBalance Float?
lastStatementDate    DateTime?

createdAt, updatedAt, deletedAt
```

#### `Transaction` (`transactions`)

```
id, userId
type     String?    // legacy: 'income' | 'expense'
category String?    // legacy
typeId     String?  // FK CatalogItem ('transaction_type')
categoryId String?  // FK CatalogItem ('transaction_category')
amount   Float
currency String @default("MXN")    // "MXN" | "USD"
description?
date     DateTime
fromAccountId? // FK FinancialAccount
creditCardId?  // FK CreditCard
toAccountId?   // FK lógico (transfers)
createdAt, updatedAt, deletedAt
```

> **Multi-divisa (fix 2026-05-13)**: si `currency = "USD"`, el server convierte a MXN al calcular balances/safe-to-spend. El cliente puede mostrar el monto en la moneda original.

#### `TransactionAudit` (`transaction_audit`) **[server only]**

```
id, transactionId, action AuditAction (CREATE|UPDATE|DELETE)
oldValue Json?, newValue Json?, changedAt
```

#### `Investment` (`investments`) **[no sync MVP]**

```
id, userId, name, type? (legacy), typeId? (FK CatalogItem)
amount, currentValue?, purchaseDate, notes?
createdAt, updatedAt
```

#### `Budget` (`budgets`)

```
id, userId, category? (legacy), categoryId? (FK CatalogItem)
limit Float, month DateTime (YYYY-MM-01), spent Float @default(0)
createdAt, updatedAt, deletedAt
@@unique([userId, category, month])     // ⚠️ usa el campo legacy, no `categoryId`
```

#### `RecurringBill` (`recurring_bills`) **[no sync MVP]**

```
id, userId, name, kind BillKind          // SUBSCRIPTION | UTILITY | RENT | INSURANCE | LOAN | MEMBERSHIP | OTHER
amount Float, currency String @default("MXN")
frequency RecurrenceFrequency             // DAILY | WEEKLY | BIWEEKLY | MONTHLY | BIMONTHLY | QUARTERLY | YEARLY
dayOfMonth Int?, dayOfWeek Int?
startDate DateTime, endDate DateTime?
fromAccountId?, creditCardId?, categoryId?
isAutoCharge Boolean @default(false)
reminderDaysBefore Int @default(3)
isIncome Boolean @default(false)
isActive Boolean @default(true)
notes?, icon?, color?
lastChargedAt?
createdAt, updatedAt, deletedAt
```

#### `InstallmentDebt` (`installment_debts`) **[no sync MVP]**

```
id, userId, name, kind InstallmentKind    // CC_MSI | PERSONAL_LOAN | BNPL
principal Float, currency String @default("MXN")
installmentAmount Float
totalInstallments Int, paidInstallments Int @default(0)
startDate DateTime, paymentDay Int
creditCardId?, fromAccountId?
interestRate Float @default(0)
notes?, isActive Boolean @default(true)
createdAt, updatedAt, deletedAt
```

### 6.4 Nutrition

#### `Meal` (`meals`)

```
id, userId, name
mealType MealType                          // BREAKFAST | LUNCH | DINNER | SNACK
date DateTime, notes?
createdAt, updatedAt, deletedAt
```

#### `FoodItem` (`food_items`)

```
id, mealId, name, quantity Float, unit String   // g, ml, oz, cup...
calories?, protein?, carbs?, fats? Float
rating       FoodRating?         // GREEN | YELLOW | RED  ← nuevo (D2)
ratingScore  Float?              // 0..100              ← nuevo (D2)
createdAt, updatedAt, deletedAt
```

> `rating`/`ratingScore` los calcula el server vía `computeFoodRating` cuando se guarda el item. El cliente puede mostrarlos pero **no debería sobrescribirlos** en push.

#### `NutritionGoal` (`nutrition_goals`)

```
id, userId
calories Float, protein Float, carbs Float, fats Float
dietPlan DietPlan?          // snapshot del plan al crear el goal — ver enum DietPlan
date DateTime @unique       // ⚠️ unique global; revisar con backend si esto rompe el cliente
createdAt, updatedAt, deletedAt
```

#### `MealTemplate` (`meal_templates`) **[no sync MVP]**

```
id, userId? (NULL = público), name, description?
mealType MealType?
isPublic Boolean @default(false)
tags String[] @default([])
totalCalories, totalProtein, totalCarbs, totalFats Float @default(0)
createdAt, updatedAt
```

#### `MealTemplateItem` (`meal_template_items`)

```
id, templateId
name, quantity Float, unit String
calories?, protein?, carbs?, fats?
sortOrder Int @default(0)
createdAt, updatedAt
```

#### `WaterIntake` (`water_intakes`) **[no sync MVP, log de dosis]**

```
id, userId, date DateTime, amountMl Int
source String?         // "manual" | "reminder" | "preset:250" | ...
createdAt
```

#### `WaterGoal` (`water_goals`) — 1 fila por user **[no sync MVP]**

```
id, userId @unique
dailyGoalMl Int @default(2000)
reminderIntervalHours Int @default(3)
updatedAt
```

#### `BodyMeasurement` (`body_measurements`) **[no sync MVP]**

```
id, userId, date
weightKg?, bodyFatPercent?
waistCm?, hipCm?, chestCm?, armCm?, thighCm?, neckCm? Float?
restingHeartRate Int?, notes?
createdAt, updatedAt, deletedAt
```

#### `LifeScore` (`life_scores`) **[server-only, read-only en cliente]**

```
id, userId, weekStart DateTime (Monday UTC)
score Int (0..100)
breakdown Json    // { foodRatings, macroAdherence, waterAdherence, mealConsistency, workoutDays, stepsAvg? }
createdAt, updatedAt
@@unique(userId, weekStart)
```

#### `DietPlanTemplate` (`diet_plan_templates`) **[catálogo global, sin userId]**

```
id, plan DietPlan @unique, name, description
dailyCalories Int
proteinPercent, carbsPercent, fatsPercent Int   // % de daily calories
sampleMeals Json
isActive Boolean @default(true)
sortOrder Int @default(0)
createdAt, updatedAt
```

> El cliente puede descargarlos vía endpoint dedicado (no expuesto aún; ver `/api/nutrition/diet-plans` que usa cookies — pendiente exponer versión móvil).

#### `MealAiLog` (`meal_ai_logs`) **[server-managed audit / state machine]**

```
id, userId, mealId? (set después de guardar)
inputType String       // PHOTO | VOICE | TEXT
inputUrl?, inputText?
aiProvider String       // GEMINI | OPENAI | CLAUDE | UNKNOWN
aiResponse Json?
status String @default("PENDING")    // PENDING | PROCESSED | FAILED
errorMessage?, processedAt?
createdAt
```

> Flow: cliente sube → status PENDING → server procesa async → PROCESSED/FAILED. Cliente polea por id. No sincronizar vía LWW (la state machine la maneja el server).

### 6.5 Family CRM

#### `FamilyMember` (`family_members`)

```
id, userId, name
relationship String           // legacy (NOT NULL)
relationshipTypeId String?    // FK CatalogItem ('family_relationship')
birthday?, email?, phone?, notes?
createdAt, updatedAt, deletedAt
```

#### `TimeLog` (`time_logs`)

```
id, userId, familyMemberId? (FK SetNull on delete)
activity String, activityTypeId? (FK CatalogItem 'time_log_activity')
duration Int (minutos), date DateTime, notes?
createdAt, updatedAt, deletedAt
```

#### `Event` (`events`)

```
id, userId, familyMemberId?
title, description?
categoryId? (FK CatalogItem 'event_category')
date DateTime, location?
isRecurring Boolean @default(false)
recurrenceType RecurrenceType?     // YEARLY | MONTHLY | WEEKLY
createdAt, updatedAt, deletedAt
```

#### `Reminder` (`reminders`)

```
id, userId, title, description?
categoryId? (FK CatalogItem 'reminder_category')
dueDate DateTime
priority Priority @default(MEDIUM)     // LOW | MEDIUM | HIGH
completed Boolean @default(false)
createdAt, updatedAt, deletedAt
```

### 6.6 Shared

#### `Notification` (`notifications`) **[solo descarga server → client, no en sync MVP]**

```
id, userId
type NotificationType   // INFO | WARNING | ERROR | SUCCESS
title, message, read Boolean @default(false), createdAt
```

#### `CatalogItem` (`catalog_items`)

Ver §4 (endpoint dedicado con ETag).

```
id, catalogType, name, slug, description?
parentId? (self-relation), level Int @default(0) (0..3)
isSystem Boolean @default(false)
userId? (NULL si isSystem=true)
icon?, color?, sortOrder Int @default(0)
metadata Json?, isActive Boolean @default(true)
createdAt, updatedAt
@@unique([catalogType, slug, userId])
```

#### `AuditLog` (`audit_logs`) **[server only]**

```
id, userId? (nullable para login fails), action String
ipAddress?, userAgent?, metadata Json?, createdAt
```

### 6.7 Achievements

#### `Achievement` (`achievements`) **[catálogo global; server-managed]**

```
id, code String @unique          // identificador estable, p. ej. "FIRST_WORKOUT"
name, description, category AchievementCategory
icon String @default("🏆")
threshold Json                    // { count: 10 } | { weightKg: 100 } | etc.
sortOrder Int @default(0)
isActive Boolean @default(true)
createdAt, updatedAt
```

#### `UserAchievement` (`user_achievements`) **[read-only / poll-on-unlock]**

```
id, userId, achievementId, unlockedAt
progress Float @default(0)        // 0..1 para mostrar partial completion en grid
metadata Json?                     // workoutId que disparó, peak value, ...
notified Boolean @default(false)  // server flippea a true cuando cliente confirma toast
@@unique(userId, achievementId)
```

> Cliente polea con `GET /api/achievements/pending` (endpoint web; pendiente exponer `/api/mobile/achievements/pending`). Hoy se puede consumir si el cliente reusa cookies — ver con backend.

### 6.8 AI Credentials

#### `AICredential` (`ai_credentials`) **[server only, apiKey encriptada]**

```
id, userId, provider AIProvider     // GEMINI | OPENAI | CLAUDE | HUGGINGFACE | COVALENT | ARBISCAN
apiKey Text (encriptada), label?
isActive Boolean @default(true)
isValid Boolean @default(false)
lastValidated DateTime?
usageCount Int @default(0)
lastUsedAt DateTime?
createdAt, updatedAt
```

### 6.9 On-Chain Tracker **[mayoría server-only]**

#### `OnchainWallet` (`onchain_wallets`)

```
id, userId, address, label, network OnchainNetwork @default(ARBITRUM)
isActive Boolean @default(true), lastSyncAt?
createdAt, updatedAt
@@unique(userId, address, network)
```

#### `OnchainTransaction` (`onchain_transactions`) **[read-only, escrita por cron Covalent/Hyperliquid/Arbiscan]**

```
id, walletId, txHash, blockNumber, timestamp
type OnchainTxType, status OnchainTxStatus, dataSource OnchainDataSource

// Token sold (outgoing)
tokenSoldAddress?, tokenSoldSymbol?, tokenSoldAmount?, tokenSoldPriceUSD? Float?

// Token bought (incoming)
tokenBoughtAddress?, tokenBoughtSymbol?, tokenBoughtAmount?, tokenBoughtPriceUSD? Float?

gasFeeETH?, gasFeeUSD? Float?
closedPnl Float?       // Hyperliquid realized P&L
rawData Json?
createdAt, updatedAt
@@unique(walletId, txHash)
```

#### `OnchainTokenInventory` (`onchain_token_inventory`) **[server-derived]**

```
id, walletId, tokenAddress, tokenSymbol
totalAmount, avgCostBasisUSD, avgCostBasisMXN Float @default(0)
createdAt, updatedAt
@@unique(walletId, tokenAddress)
```

#### `OnchainFiscalEvent` (`onchain_fiscal_events`) **[server-derived]**

```
id, transactionId @unique
method FiscalMethod @default(AVERAGE_COST)
costBasisUSD, costBasisMXN, proceedsUSD, proceedsMXN, gainLossUSD, gainLossMXN Float
gasFeeDeduction Float @default(0)
closedPnlUSD Float?
fiscalPeriod String       // "2026-Q1", "2026-03"
exchangeRate Float        // USD/MXN al momento del cálculo
createdAt, updatedAt
```

### 6.10 Fiscal (SAT México)

#### `FiscalProfile` (`fiscal_profiles`) — 1-1 con User

```
id, userId @unique
regimes TaxRegime[]              // array de regímenes
rfc?, fiscalYear Int @default(2026)
arrendamientoMode ArrendamientoDeductionMode?    // BLIND_35 | REAL_EXPENSES
createdAt, updatedAt
```

#### `FiscalIncome` (`fiscal_incomes`)

```
id, userId, regime TaxRegime
source FiscalIncomeSource @default(MANUAL)    // TRANSACTION | MANUAL | ONCHAIN
transactionId? @unique
description, grossAmount Float, isrWithheld Float @default(0), netAmount Float
payerName?, payerRfc?
period DateTime (YYYY-MM-01), date DateTime
createdAt, updatedAt
```

#### `FiscalDeduction` (`fiscal_deductions`)

```
id, userId, categoryId (FK CatalogItem 'fiscal_deduction_category', NOT NULL)
regime TaxRegime?   // NULL = deducción personal (aplica a todos los regímenes)
description, amount Float, receiptNumber?, payeeName?, payeeRfc?
period DateTime, date DateTime
createdAt, updatedAt
```

#### `FiscalIsrCalculation` (`fiscal_isr_calculations`) **[server-only, read-only en cliente]**

```
id, userId, period DateTime, isAnnual Boolean @default(false)
totalIncome, totalDeductions, taxableBase Float
lowerLimit, surplus, surplusRate, surplusTax, fixedFee, grossIsr Float
totalWithheld, previousPayments Float @default(0)
isrPayable Float, isrInFavor Float @default(0)
createdAt, updatedAt
@@unique(userId, period, isAnnual)
```

> El módulo fiscal **no está en sync MVP**. Si la app móvil va a editar deducciones/ingresos, hay que agregar las entidades a `entities.ts` (probable Fase F).

### 6.11 Sync (server-managed)

#### `SyncDevice` (`sync_devices`)

```
id String @id          // ⚠️ UUID v4 generado por el cliente
userId
platform String        // "android" | "ios"
deviceName?, appVersion?, userAgent?
currentTokenFamily?    // rotación de refresh tokens
lastSyncAt?, lastPushedAt?, lastLoginAt DateTime @default(now())
revokedAt?
createdAt, updatedAt
```

#### `SyncOperationLog` (`sync_operation_log`) — idempotencia

```
opId String @id     // idempotency key del cliente
deviceId, serverId?
appliedAt
```

---

## 7. Enums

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
RecurrenceFrequency        = DAILY | WEEKLY | BIWEEKLY | MONTHLY | BIMONTHLY | QUARTERLY | YEARLY
BillKind                   = SUBSCRIPTION | UTILITY | RENT | INSURANCE | LOAN | MEMBERSHIP | OTHER
InstallmentKind            = CC_MSI | PERSONAL_LOAN | BNPL
AchievementCategory        = GYM_VOLUME | GYM_STREAK | GYM_PR | CARDIO_DISTANCE | CARDIO_PACE | NUTRITION_STREAK | NUTRITION_GOAL_HIT | FINANCE_BUDGET_HIT | FAMILY_EVENT_HOST | GENERAL
DietPlan                   = BALANCED | KETO | MEDITERRANEAN | HIGH_PROTEIN | LOW_CARB | VEGAN | VEGETARIAN | CUSTOM
FoodRating                 = GREEN | YELLOW | RED
```

---

## 8. `CatalogItem.catalogType` conocidos

Discriminadores actualmente sembrados (`code/prisma/seeds/`):

| `catalogType` | Usado por | `isSystem` |
|---------------|-----------|------------|
| `transaction_type` | `Transaction.typeId` | Sí |
| `transaction_category` | `Transaction.categoryId` | Sí + user |
| `investment_type` | `Investment.typeId` | Sí |
| `budget_category` | `Budget.categoryId` | Sí + user |
| `exercise_type` | `Exercise.exerciseTypeId`, `WorkoutTemplateExercise.exerciseTypeId`, `OneRmRecord.exerciseTypeId` | Sí |
| `muscle_group` | `Exercise.muscleGroupId`, `WorkoutTemplateExercise.muscleGroupId` | Sí |
| `equipment` | `Exercise.equipmentId`, `WorkoutTemplateExercise.equipmentId` | Sí |
| `family_relationship` | `FamilyMember.relationshipTypeId` | Sí |
| `time_log_activity` | `TimeLog.activityTypeId` | Sí |
| `event_category` | `Event.categoryId` | Sí + user |
| `reminder_category` | `Reminder.categoryId` | Sí + user |
| `fiscal_deduction_category` | `FiscalDeduction.categoryId` | Sí |
| `recurring_bill_category` | `RecurringBill.categoryId` | Sí + user |

> Verificar valores exactos en `code/prisma/seeds/*.ts` antes de hardcodear en el cliente. Los `isSystem: true` están garantizados en producción; los user-scoped son opcionales.

---

## 9. Tablas server-only / no sincronizables

Existen en DB pero **NO** entran al flujo `/sync/pull`/`/sync/push`. Si la app necesita alguna, exponer un endpoint dedicado o agregarla a `entities.ts`.

**Identidad / sesión web**: `accounts`, `sessions`, `verification_tokens` (NextAuth — el móvil usa JWT propio).

**Server-only writes**: `audit_logs`, `transaction_audit`, `ai_credentials`, `sync_devices`, `sync_operation_log`, `workout_streaks`, `one_rm_records`, `cardio_splits`, `cardio_heart_rate_zones`, `life_scores`, `meal_ai_logs` (state machine), `user_achievements` (server flippea `notified`), `onchain_*` (cron Covalent/Hyperliquid/Arbiscan).

**No sync MVP pero potencialmente útiles**: `profiles`, `workout_progress`, `workout_templates`/`workout_template_exercises`/`cardio_template_targets`, `meal_templates`/`meal_template_items`, `investments`, `budgets` (sí está en sync — caveat unique constraint), `recurring_bills`, `installment_debts`, `water_intakes`, `water_goals`, `body_measurements`, `diet_plan_templates`, `fiscal_*`, `notifications`, `achievements`.

Para agregar una entidad nueva al sync: editar `code/lib/sync/entities.ts`, añadir índices `(userId, updatedAt)` y `(userId, deletedAt)` en la migration, replicar el cambio en `SYNC_ENTITIES.md` y este documento.

---

## 10. Variables de entorno relevantes

Solo las que afectan al canal móvil — el resto vive en `code/.env.local` / `.env.production`.

| Variable | Quién | Para qué |
|----------|-------|----------|
| `NEXTAUTH_SECRET` | server | Base del secret JWT (compartido con web). |
| `MOBILE_JWT_SALT` | server | Salt que diferencia tokens móviles de web. **Rotar invalida todos los tokens móviles**. |
| `DATABASE_URL` | server | Postgres connection string. |
| `NEXTAUTH_URL` | server | Base URL absoluta (para emails, etc.). |

Generación de `MOBILE_JWT_SALT`: `openssl rand -hex 32`.

> Ver [`ENV.md`](./ENV.md) para detalles de rotación.

---

## 11. Códigos de error y manejo en cliente

| HTTP / `reason` | Significado | Acción cliente |
|-----------------|-------------|----------------|
| `400 Invalid JSON` / `Validation failed` | Body malformado. | Bug del cliente: revisar payload y schema Zod. |
| `401 unauthorized` (auth/me, sync, catalog) | Access token expirado o inválido. | Llamar `/auth/refresh`. Si refresh también 401 → re-login. |
| `401 Invalid credentials` (login) | Email/password incorrectos. | Mostrar error UX al user. |
| `401 Refresh token reuse detected.` | Detección de reuso; el device fue revocado. | Borrar tokens locales y forzar re-login. |
| `403 Email not verified` (login, prod) | Email no verificado. | Mostrar pantalla de "revisa tu correo". |
| `403 Device mismatch` (sync) | `deviceId` del body ≠ JWT. | Bug del cliente: re-validar `deviceId` guardado. |
| `404 Not found` (auth/me) | User borrado. | Borrar tokens y re-login. |
| `500` | Error server. | Retry con backoff. Si persiste, reportar. |
| `push.status = "conflict"`, `reason = "server_newer"` | Otro device editó después. | Mostrar diff y elegir; default = aceptar `serverVersion`. |
| `push.status = "conflict"`, `reason = "deleted_on_server"` | Otro device borró. | Eliminar local sin warning. |
| `push.status = "rejected"`, `reason = "forbidden"` | Scope mismatch (bug). | Log y borrar local; reportar a backend. |
| `push.status = "rejected"`, `reason = "missing_<fk>"` | Parent no se incluyó. | Bug del cliente: re-emitir batch incluyendo el parent primero. |
| `push.status = "rejected"`, `reason = "missing_server_id"` | `op=delete` sin `serverId`. | Si el row nunca se pushó, simplemente borrar local sin enviar. |
| `push.status = "rejected"`, `reason = "unknown_entity"` | `entity` no reconocido. | Bug del cliente: typo o entidad no soportada por backend. |

---

## 12. Cómo regenerar este documento

Cuando cambie `schema.prisma`, `entities.ts`, o los handlers de `/api/mobile/*`:

```bash
# Desde la raíz del repo
diff <(git show HEAD:code/prisma/schema.prisma) code/prisma/schema.prisma
diff <(git show HEAD:code/lib/sync/entities.ts) code/lib/sync/entities.ts
ls code/app/api/mobile/   # ver si hay rutas nuevas
```

Si hay cambios:
1. Actualizar §5 (entidades sincronizables) y `SYNC_ENTITIES.md`.
2. Actualizar §6 (schema) — añadir tablas/campos/enums nuevos.
3. Si hay endpoint nuevo bajo `/api/mobile/*`, documentarlo en §2–§4 con request/response shape.
4. Bump "Última sincronización" arriba.

**Fuentes canónicas** (en orden de prioridad si hay duda):
1. `code/prisma/schema.prisma`
2. `code/lib/sync/entities.ts`
3. `code/lib/validations/mobile-*.ts`
4. `code/app/api/mobile/**/route.ts`
5. `code/lib/sync/pull-handler.ts` / `push-handler.ts`
6. `code/lib/auth/mobile-jwt.ts` / `mobile-middleware.ts`
