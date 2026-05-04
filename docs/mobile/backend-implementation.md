# Mobile API — Contrato de transporte

> **Audiencia**: agente que está implementando la app Android (KMM) en `/home/.../mobile/`. Este documento describe el **wrapper de transporte** que envuelve cada operación HTTP contra el backend Next.js: shapes exactas de request/response, headers, códigos de estado y modelo de error.
>
> **Complementa** a:
> - `DATABASE_SCHEMA.md` — modelos Prisma y campos por entidad (la "carga útil" dentro de `data` y `upserts`).
> - `BACKEND_IMPLEMENTATION.md` — plan de implementación server-side (este documento describe lo que **ya quedó** implementado, no el plan).
> - `ANDROID_IMPLEMENTATION.md` — guía cliente.
>
> **Estado**: contrato vigente al 2026-04-25 sobre la rama `feature/mobile-backend-sync`. Todos los endpoints están live bajo `/api/mobile/*`. Los archivos de referencia en el monorepo son:
> - Routes: `code/app/api/mobile/{auth,sync,catalog}/...`
> - Validators Zod: `code/lib/validations/mobile-{auth,sync}.ts`
> - JWT: `code/lib/auth/mobile-jwt.ts`
> - Middleware bearer: `code/lib/auth/mobile-middleware.ts`
> - Sync handlers: `code/lib/sync/{pull,push}-handler.ts`, `code/lib/sync/entities.ts`

---

## Índice

- [1. Base URL, transport y headers](#1-base-url-transport-y-headers)
- [2. Modelo de errores (uniforme)](#2-modelo-de-errores-uniforme)
- [3. Autenticación](#3-autenticación)
  - [3.1 `POST /api/mobile/auth/login`](#31-post-apimobileauthlogin)
  - [3.2 `POST /api/mobile/auth/refresh`](#32-post-apimobileauthrefresh)
  - [3.3 `POST /api/mobile/auth/logout`](#33-post-apimobileauthlogout)
  - [3.4 `GET /api/mobile/auth/me`](#34-get-apimobileauthme)
- [4. Sincronización](#4-sincronización)
  - [4.1 `POST /api/mobile/sync/pull`](#41-post-apimobilesyncpull)
  - [4.2 `POST /api/mobile/sync/push`](#42-post-apimobilesyncpush)
- [5. Catálogo](#5-catálogo)
  - [5.1 `GET /api/mobile/catalog`](#51-get-apimobilecatalog)
- [6. JWT — claims y ciclo de vida](#6-jwt--claims-y-ciclo-de-vida)
- [7. CORS](#7-cors)
- [8. Convenciones de tipos](#8-convenciones-de-tipos)
- [9. Lo que NO está implementado todavía](#9-lo-que-no-está-implementado-todavía)
- [Anexo A — Tabla compacta de status codes](#anexo-a--tabla-compacta-de-status-codes)

---

## 1. Base URL, transport y headers

### Base URL

| Entorno | URL base |
|---|---|
| Producción | `https://dashboard.malacaran8n.uk/api/mobile` |
| Dev (host) | `http://localhost:3000/api/mobile` |
| Dev (Docker) | `http://localhost:3003/api/mobile` |

### Transport general

- **Protocolo**: HTTPS en prod, HTTP en dev. HTTP/1.1 o HTTP/2 según TLS terminator (Cloudflare).
- **Content-Type request**: `application/json; charset=utf-8` para todo `POST`. El body se parsea con `req.json()` — JSON malformado responde **400** con `{ "error": "Invalid JSON" }` (login) o `{ "error": "Invalid request" }` (resto).
- **Content-Type response**: `application/json; charset=utf-8`, salvo `304 Not Modified` (sin body) y preflight `204 No Content` (sin body).
- **Métodos por endpoint**: cada ruta declara explícitamente solo los verbos que usa (`POST` para mutaciones, `GET` para `me`/`catalog`) más `OPTIONS` para preflight CORS. Cualquier otro método responde **405**.

### Headers de request

| Header | Cuándo enviarlo | Notas |
|---|---|---|
| `Authorization: Bearer <accessToken>` | Todos los endpoints **excepto** `login` y `refresh`. | Case-insensitive. Formato exacto: `Bearer ` + token. Se valida con la regex `^Bearer\s+(.+)$`. |
| `Content-Type: application/json` | Todo `POST` con body. | El servidor llama `req.json()` directamente; sin este header el cliente debe garantizar igual el cuerpo JSON válido. |
| `If-None-Match: "<etag>"` | Solo `GET /catalog` (opcional). | Si coincide con el ETag actual, el server responde `304` sin body. Comillas dobles incluidas — son parte del valor del ETag. |
| `User-Agent` | Recomendado en `login` (no obligatorio). | Si lo envías, el server **lo guarda** en `SyncDevice.userAgent` (máx 500 chars). No se valida el shape. |

> ⚠️ **No existe header `X-Client` ni similar**. El servidor identifica al cliente por el JWT (`deviceId` claim) y por los campos `platform`/`appVersion` que el cliente declara en `login`. No envíes headers custom no listados aquí — el preflight CORS solo permite `Authorization, Content-Type, If-None-Match`.

### Headers de response

| Header | Endpoints | Valor |
|---|---|---|
| `Content-Type` | Todos con body | `application/json; charset=utf-8` |
| `ETag` | `GET /catalog` (200 y 304) | `"<sha1-hex>"` (40 chars hex entre comillas dobles) |
| `Cache-Control` | `GET /catalog` (200 y 304) | `private, no-cache` |
| `Access-Control-Allow-Origin` | Todos | `*` (inyectado por `next.config.ts`) |
| `Access-Control-Allow-Methods` | Todos | `GET, POST, OPTIONS` |
| `Access-Control-Allow-Headers` | Todos | `Authorization, Content-Type, If-None-Match` |
| `Access-Control-Max-Age` | Todos | `86400` |

---

## 2. Modelo de errores (uniforme)

El backend tiene **dos formatos** de error coexistiendo. El cliente debe parsear ambos.

### 2.1 Formato A — errores de auth/middleware (401)

Generado por `lib/auth/mobile-middleware.ts → handleMobileAuth`. Aplica a `logout`, `me`, `sync/pull`, `sync/push`, `catalog` cuando el bearer token es inválido, expirado, ausente, o el dispositivo está revocado/desconocido.

```json
{
  "error": "unauthorized",
  "message": "Invalid or expired access token"
}
```

Mensajes posibles:
- `"Missing bearer token"` — header `Authorization` ausente o sin `Bearer `.
- `"Invalid or expired access token"` — JWT inválido, mal firmado, expirado, audience/issuer incorrecto, o claims faltantes (`userId`/`deviceId`).
- `"Unknown device"` — el `deviceId` del JWT no existe en `sync_devices` o no pertenece al `userId` del JWT.
- `"Device revoked"` — `sync_devices.revokedAt IS NOT NULL`.

**Acción cliente**: intentar `refresh` una sola vez. Si vuelve a 401, hacer logout local y forzar re-login.

### 2.2 Formato B — errores de validación / negocio

Cada ruta define su propio shape para errores que no son de bearer:

```json
// 400 — JSON malformado
{ "error": "Invalid JSON" }                  // solo login
{ "error": "Invalid request" }               // refresh, sync/*

// 400 — falla de Zod
{
  "error": "Validation failed",              // login
  "details": { "formErrors": [], "fieldErrors": { "email": ["Invalid email"] } }
}
{
  "error": "Invalid request",                // sync/pull, sync/push
  "details": { "formErrors": [], "fieldErrors": { ... } }
}

// 401 — credenciales/refresh
{ "error": "Invalid credentials" }                                  // login
{ "error": "Invalid refresh token" }                                // refresh (token mal formado/expirado)
{ "error": "Device not found or revoked" }                          // refresh (dispositivo eliminado o revocado)
{ "error": "Refresh token reuse detected. Please log in again." }   // refresh (rotación rota → device revocado por server)

// 403
{ "error": "Email not verified" }    // login en producción cuando emailVerified IS NULL
{ "error": "Device mismatch" }       // sync/* cuando body.deviceId !== JWT.deviceId

// 404
{ "error": "Not found" }             // me, cuando el userId del JWT no existe (caso límite)
```

> **Importante**: el campo `details` solo aparece en errores de validación (Zod). Cuando aparece, su shape es el output de `zodError.flatten()` — `{ formErrors: string[], fieldErrors: Record<string, string[]> }`.

### 2.3 Errores que **no** existen todavía

- **No hay 429**. No hay rate limiting implementado en el backend móvil. No esperes ni manejes `Too Many Requests` por ahora — el backoff que implementes en el cliente cubrirá futuros 429 cuando se añadan.
- **No hay 409 a nivel HTTP**. Los conflictos LWW del push **no devuelven 409**. Llegan como `200 OK` con el campo `status: "conflict"` dentro de cada item de `results[]`. Ver §4.2.
- **No hay 5xx documentados**. Cualquier excepción no manejada cae al handler default de Next.js → 500 con HTML (no JSON). Trata `5xx` como reintentable con backoff.

---

## 3. Autenticación

### 3.1 `POST /api/mobile/auth/login`

Autentica con email/password y registra (o rota credenciales de) un dispositivo.

**Headers**: `Content-Type: application/json`. **No** envíes `Authorization`.

**Request body**:

```json
{
  "email": "user@example.com",
  "password": "secret",
  "deviceId": "550e8400-e29b-41d4-a716-446655440000",
  "deviceName": "Pixel 8 Pro",
  "platform": "android",
  "appVersion": "1.0.0",
  "userAgent": "DashboardApp/1.0.0 Android/14"
}
```

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `email` | string | sí | formato email |
| `password` | string | sí | min 1 char |
| `deviceId` | string (UUID v4) | sí | UUID válido. Generado **una sola vez** por instalación, persistido en almacenamiento seguro del cliente. |
| `deviceName` | string | no | 1–100 chars |
| `platform` | enum | sí | `"android"` \| `"ios"` |
| `appVersion` | string | sí | 1–20 chars |
| `userAgent` | string | no | ≤ 500 chars |

**Response 200**:

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi...",
  "accessTokenExpiresAt": 1729460100000,
  "refreshTokenExpiresAt": 1734644100000,
  "user": {
    "id": "clabcd1234567890",
    "email": "user@example.com",
    "name": "Luis",
    "role": "USER"
  },
  "device": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "registeredAt": 1729459100000
  }
}
```

| Campo | Tipo | Notas |
|---|---|---|
| `accessTokenExpiresAt` | int (epoch ms) | **Timestamp absoluto**, no `expiresIn`. Calcúlalo en cliente como `now + 15min` para verificar; pero usa este valor como autoritativo. |
| `refreshTokenExpiresAt` | int (epoch ms) | Idem; vida útil 60 días. |
| `user.name` | string \| null | nullable |
| `user.role` | string | actualmente `"USER"` o `"ADMIN"` (no enum estricto en response) |
| `device.registeredAt` | int (epoch ms) | `createdAt` del registro `sync_devices` (primer login del dispositivo). En logins subsecuentes mantiene su valor original. |

**Errores**:

| Código | Body | Causa |
|---|---|---|
| 400 | `{ "error": "Invalid JSON" }` | body no parseable |
| 400 | `{ "error": "Validation failed", "details": {...} }` | falla Zod |
| 401 | `{ "error": "Invalid credentials" }` | usuario no existe **o** password incorrecto (no diferencia para no leakear enumeración) |
| 403 | `{ "error": "Email not verified" }` | solo en `NODE_ENV=production`. En dev este check se salta. |

**Side effects**:
- Crea o actualiza fila en `sync_devices` con `currentTokenFamily = <UUID>`. Si el `deviceId` ya existía y estaba `revokedAt`, se **resucita** poniendo `revokedAt = NULL`.
- Escribe registro en `audit_logs` con `action="LOGIN"` o `"LOGIN_FAILED"`.

---

### 3.2 `POST /api/mobile/auth/refresh`

Rota access + refresh tokens. **Implementa rotación con detección de reuso**: el refresh anterior queda inutilizable; presentarlo dos veces revoca todo el dispositivo.

**Headers**: `Content-Type: application/json`. **No** envíes `Authorization`.

**Request body**:

```json
{ "refreshToken": "eyJhbGciOi..." }
```

**Response 200**:

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi...",
  "accessTokenExpiresAt": 1729461000000,
  "refreshTokenExpiresAt": 1734645000000
}
```

> El response de refresh **no incluye** `user` ni `device` — esos solo vienen en login. Si el cliente perdió esos datos, llamar a `GET /me` después.

**Errores**:

| Código | Body | Causa |
|---|---|---|
| 400 | `{ "error": "Invalid request" }` | body no parseable o falta `refreshToken` |
| 401 | `{ "error": "Invalid refresh token" }` | JWT mal firmado, expirado, audience/issuer incorrecto, o claims (`userId`/`deviceId`/`tokenFamily`) faltantes |
| 401 | `{ "error": "Device not found or revoked" }` | el `deviceId` del JWT no existe, está revocado, o el `userId` no coincide |
| 401 | `{ "error": "Refresh token reuse detected. Please log in again." }` | el `tokenFamily` del JWT ya no es el actual del device → server pone `revokedAt=now`, `currentTokenFamily=NULL`. **El device queda permanentemente bloqueado** hasta que el usuario haga login nuevo. |

**Comportamiento de rotación** (importante para el cliente):
1. Cliente llama refresh → server emite par nuevo (access + refresh) con `tokenFamily` nuevo.
2. Server actualiza `sync_devices.currentTokenFamily` al nuevo valor. **El refresh viejo queda inválido inmediatamente.**
3. Si el cliente reintenta con el refresh viejo (por ej. tras un crash mid-rotación), el server detecta `tokenFamily mismatch` y revoca el device.

**Implicación cliente**: la rotación de refresh **debe ser atómica**. Persistir el nuevo refresh **antes** de descartar el viejo. Si dos requests concurrentes intentan refresh con el mismo token, una ganará y la otra causará revocación.

---

### 3.3 `POST /api/mobile/auth/logout`

Revoca el dispositivo actual. Idempotente.

**Headers**: `Authorization: Bearer <accessToken>`.

**Request body**: ninguno (puede mandarse `{}` o vacío).

**Response 200**: `{ "success": true }`

**Errores**: solo 401 vía middleware (ver §2.1).

**Side effects**: `sync_devices.revokedAt = now`, `currentTokenFamily = NULL`, `audit_logs` con `action="LOGOUT"`.

---

### 3.4 `GET /api/mobile/auth/me`

Devuelve el perfil del usuario autenticado.

**Headers**: `Authorization: Bearer <accessToken>`.

**Response 200**:

```json
{
  "user": {
    "id": "clabcd1234567890",
    "email": "user@example.com",
    "name": "Luis",
    "role": "USER",
    "image": "https://..."
  }
}
```

| Campo | Tipo | Notas |
|---|---|---|
| `name` | string \| null | nullable |
| `image` | string \| null | URL de avatar; nullable |

**Errores**: 401 (middleware), 404 `{ "error": "Not found" }` si el `userId` del JWT ya no existe.

---

## 4. Sincronización

### 4.1 `POST /api/mobile/sync/pull`

Delta-pull paginado por entidad. Devuelve cambios desde un cursor por entidad.

> ⚠️ **Importante**: el pull es **POST con body JSON**, **no** GET con query string. La pregunta sobre "cómo viaja `tables[]` en query string" no aplica — `entities` viaja como array dentro del body JSON. Esto se decidió así por:
> 1. Los cursors son objetos compuestos (`{updatedAt, id}` por entidad), incompatibles con query strings simples.
> 2. Los `entities[]` pueden ser hasta 15 strings — supera longitudes razonables de URL si se concatenan.
> 3. Cache-busting innecesario (este endpoint nunca se cachea).

**Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.

**Request body**:

```json
{
  "deviceId": "550e8400-e29b-41d4-a716-446655440000",
  "since": 1729400000000,
  "entities": [
    "workout", "cardio_session", "exercise", "exercise_set",
    "meal", "food_item", "nutrition_goal",
    "financial_account", "credit_card", "transaction", "budget",
    "family_member", "time_log", "event", "reminder"
  ],
  "cursors": {
    "workout":     { "updatedAt": 1729450000000, "id": "cm123abc" },
    "transaction": { "updatedAt": 1729451111000, "id": "cm456def" }
  },
  "pageSize": 500
}
```

| Campo | Tipo | Obligatorio | Validación |
|---|---|---|---|
| `deviceId` | string (UUID) | sí | **debe coincidir** con el `deviceId` del JWT, sino → 403 `Device mismatch` |
| `since` | int (epoch ms) | no (default `0`) | min `0`. Watermark global "tráeme todo lo que cambió después de esto". Solo aplica a entidades **sin** cursor. |
| `entities` | string[] | sí | min 1. Strings desconocidas se **ignoran silenciosamente** (no error). Lista oficial en §4.1.1. |
| `cursors` | `Record<string, {updatedAt:int, id:string}>` | no (default `{}`) | Por entidad, sobrescribe `since`. Para reanudar paginación. |
| `pageSize` | int | no (default `500`) | min 1, max 1000. Aplica **por entidad**. |

#### 4.1.1 Entidades válidas (15)

```
workout, cardio_session, exercise, exercise_set,
meal, food_item, nutrition_goal,
financial_account, credit_card, transaction, budget,
family_member, time_log, event, reminder
```

Strings fuera de esta lista se ignoran sin error (no aparecen en `entities` del response). Definición canónica en `code/lib/sync/entities.ts:SYNC_ENTITIES`.

**Response 200** — formato **agrupado por entidad** (no aplanado):

```json
{
  "serverTime": 1729460200000,
  "entities": {
    "workout": {
      "upserts": [
        {
          "id": "cm123abc",
          "userId": "clxyz",
          "name": "Push Day",
          "type": "GYM",
          "date": "2026-04-20T10:00:00.000Z",
          "duration": 60,
          "notes": null,
          "createdAt": "2026-04-20T10:00:00.000Z",
          "updatedAt": "2026-04-20T10:30:00.000Z",
          "deletedAt": null
        }
      ],
      "deletes": ["cm9oldid", "cm10oldid"],
      "nextCursor": { "updatedAt": 1729459900000, "id": "cm500last" },
      "hasMore": true
    },
    "exercise": {
      "upserts": [],
      "deletes": [],
      "nextCursor": null,
      "hasMore": false
    }
  }
}
```

| Campo | Tipo | Notas |
|---|---|---|
| `serverTime` | int (epoch ms) | tiempo del server al iniciar el pull. Úsalo como nuevo `since` global solo si **todas** las entidades llegaron con `hasMore=false`. |
| `entities[name].upserts` | array de objetos | filas a hacer `upsert` localmente. Los timestamps internos (`createdAt`, `updatedAt`, `deletedAt`) llegan como **strings ISO-8601 UTC** (`Z` final) — formato Prisma/JSON.stringify nativo. Convertir a Long/Date en el cliente. |
| `entities[name].deletes` | string[] | IDs a borrar (tombstone): filas que tienen `deletedAt IS NOT NULL` en el server. |
| `entities[name].nextCursor` | object \| null | si `hasMore=true`, **debes** pasar este cursor en el siguiente pull. Si `hasMore=false`, `nextCursor` puede ser null o el último item — irrelevante. |
| `entities[name].hasMore` | boolean | `true` ⇒ hay más páginas para esta entidad. El cliente debe loopear. |

**Semántica del cursor**: el server hace `WHERE (updatedAt > since OR deletedAt > since) ORDER BY updatedAt ASC, id ASC LIMIT pageSize+1`. Si vuelven `pageSize+1` filas, hay más páginas. El cursor es `{updatedAt, id}` del último item retornado. **Una fila puede aparecer en `upserts` Y luego en `deletes` en pulls posteriores** si fue eliminada después.

**Ordering garantizado**: dentro de un mismo `entities[name]`, todos los items vienen ordenados por `(updatedAt asc, id asc)`. Entre entidades distintas no hay orden — el cliente debe respetar el orden de dependencias en escritura local (parents primero: ver `SYNC_ENTITIES[*].order` en §4.2).

**Errores**:

| Código | Body | Causa |
|---|---|---|
| 400 | `{ "error": "Invalid request", "details": {...} }` | falla Zod |
| 401 | `{ "error": "unauthorized", "message": "..." }` | bearer inválido |
| 403 | `{ "error": "Device mismatch" }` | `body.deviceId !== JWT.deviceId` |

**Side effects**: `sync_devices.lastSyncAt = serverTime`.

---

### 4.2 `POST /api/mobile/sync/push`

Aplica un batch de operaciones del cliente al server. Idempotente vía `opId`.

**Headers**: `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.

**Request body**:

```json
{
  "deviceId": "550e8400-e29b-41d4-a716-446655440000",
  "clientTime": 1729460200000,
  "operations": [
    {
      "opId": "b4f7d8e0-1234-4abc-9def-000000000001",
      "entity": "workout",
      "op": "upsert",
      "localId": "local-uuid-1",
      "serverId": null,
      "clientUpdatedAt": 1729460100000,
      "data": {
        "name": "Leg Day",
        "type": "GYM",
        "date": "2026-04-20T10:00:00.000Z",
        "duration": 45,
        "notes": null
      }
    },
    {
      "opId": "c5a8e9f1-2345-4bcd-aef0-000000000002",
      "entity": "exercise",
      "op": "upsert",
      "localId": "local-uuid-2",
      "serverId": null,
      "parentRef": {
        "entity": "workout",
        "opId": "b4f7d8e0-1234-4abc-9def-000000000001"
      },
      "clientUpdatedAt": 1729460100000,
      "data": {
        "name": "Squat",
        "muscleGroup": "LEGS",
        "order": 1
      }
    }
  ]
}
```

| Campo top-level | Tipo | Validación |
|---|---|---|
| `deviceId` | string (UUID) | debe coincidir con JWT, sino → 403 |
| `clientTime` | int (epoch ms) | informativo (audit). El server usa su propio reloj para resolución de conflictos. |
| `operations` | array | min 1, **max 500** por request |

| Campo de operación | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `opId` | string (UUID v4) | sí | **clave de idempotencia**. Reenvíos del mismo `opId` regresan el resultado original cacheado (ver §4.2.2). El cliente debe generarlo y persistirlo antes del primer envío. |
| `entity` | string | sí | una de las 15 (§4.1.1). Si no es válida → `status="rejected"`, `reason="unknown_entity"`. |
| `op` | enum | sí | `"upsert"` \| `"delete"` |
| `localId` | string | sí | ID del cliente. **Solo para tu uso** — el server lo recibe pero no lo persiste. Útil para correlacionar resultado en cliente. |
| `serverId` | string \| null | no | Si `null` → **create**. Si presente → **update** o **delete** sobre esa fila. |
| `parentRef` | `{entity, opId}` \| ausente | depende | **Obligatorio para entidades anidadas** sin `serverId` previo del padre. Ver §4.2.1. |
| `clientUpdatedAt` | int (epoch ms) | sí | Para LWW. Si el server tiene `updatedAt > clientUpdatedAt`, conflicto. |
| `data` | object | depende | Forma de la fila (campos del modelo Prisma). El server **borra** `id`, `userId`, `createdAt`, `updatedAt`, `deletedAt` antes de aplicar — no intentes setearlos. Schema completo por entidad en `DATABASE_SCHEMA.md`. |

#### 4.2.1 `parentRef` — entidades anidadas

Las entidades sin `userId` directo (`cardio_session`, `exercise`, `exercise_set`, `food_item`) se scopean por su padre. Cuando el cliente crea un padre **y** un hijo en el mismo batch, el hijo no conoce todavía el `serverId` del padre.

Patrón: el hijo declara `parentRef: { entity: "<padre>", opId: "<opId del padre en este mismo batch>" }`. El server:
1. Ordena las operaciones por `SYNC_ENTITIES[*].order` (workout=1, exercise=2, exercise_set=3, etc.). **Padres primero, hijos después.**
2. Cuando aplica el padre, guarda `idMap[opId padre] = serverId nuevo`.
3. Cuando aplica el hijo, mira `parentRef.opId` en `idMap` y reescribe el FK (`workoutId`, `mealId`, etc.) en `data`.

Si el padre falla, el hijo se rechaza con `reason="missing_<foreignKey>"` (p. ej. `missing_workoutId`).

Mapping FK por entidad:

| Entidad hija | `foreignKey` | Padre |
|---|---|---|
| `cardio_session` | `workoutId` | `workout` |
| `exercise` | `workoutId` | `workout` |
| `exercise_set` | `exerciseId` | `exercise` |
| `food_item` | `mealId` | `meal` |

#### 4.2.2 Idempotencia

Antes de procesar cada op, el server consulta `sync_operation_log` por `opId`. Si existe:

```json
{ "opId": "b4f7...", "status": "applied", "serverId": "<el de antes>" }
```

Por eso es seguro reenviar el mismo batch tras un timeout o un 5xx — los `opId` que ya se aplicaron no se duplican.

**Response 200**:

```json
{
  "serverTime": 1729460300000,
  "results": [
    {
      "opId": "b4f7d8e0-1234-4abc-9def-000000000001",
      "status": "applied",
      "serverId": "cm_new_workout_id",
      "serverUpdatedAt": 1729460300000
    },
    {
      "opId": "c5a8e9f1-2345-4bcd-aef0-000000000002",
      "status": "applied",
      "serverId": "cm_new_exercise_id",
      "serverUpdatedAt": 1729460300000
    }
  ]
}
```

**El batch siempre vuelve `200 OK`** aunque algunas ops fallen. La granularidad de éxito/error es **por operación** dentro de `results[]` — el cliente debe iterar.

#### 4.2.3 `status` por operación

```ts
type Status = "applied" | "conflict" | "rejected"
```

##### `applied`

```json
{
  "opId": "...",
  "status": "applied",
  "serverId": "cm_xxx",
  "serverUpdatedAt": 1729460300000
}
```

La op se aplicó. `serverId` siempre presente para upsert; para delete también (es el id de la fila tombstoneada).

> ⚠️ Si fue un reenvío idempotente (ya estaba en `sync_operation_log`), `serverUpdatedAt` puede venir **ausente** (no cacheado). Solo `serverId`. El cliente debe tolerar la ausencia.

##### `conflict` (LWW — Last Write Wins por server)

```json
{
  "opId": "...",
  "status": "conflict",
  "reason": "server_newer",
  "serverVersion": {
    "id": "cm_xxx",
    "userId": "clxyz",
    "name": "Leg Day (renamed)",
    "updatedAt": "2026-04-20T11:00:00.000Z",
    "deletedAt": null
    // ... el row completo
  }
}
```

`reason` posibles:
- `server_newer` — `existing.updatedAt > op.clientUpdatedAt`. La fila del server es más reciente que la versión del cliente.
- `deleted_on_server` — solo en upserts: la fila existe pero tiene `deletedAt IS NOT NULL`. Cliente intentó modificar algo que ya fue borrado.

Acción cliente sugerida: hacer `upsertFromServer(serverVersion)` localmente. Si la edición del usuario sigue siendo válida sobre la versión nueva, generar nueva op con `clientUpdatedAt = now` y `serverId = serverVersion.id`.

##### `rejected`

```json
{ "opId": "...", "status": "rejected", "reason": "forbidden" }
```

`reason` documentados:
- `unknown_entity` — `entity` no está en la lista oficial.
- `missing_server_id` — `op="delete"` sin `serverId`.
- `forbidden` — la fila objetivo no pertenece al `userId` autenticado (cross-user attempt).
- `missing_<foreignKey>` — entidad anidada sin `parentRef` resuelto y sin `serverId` previo del padre.
- cualquier otro string — vino de un `Error.message` no clasificado (p. ej. constraint violation de Prisma). Trata como no-reintentable salvo que el mensaje sugiera transient.

**Errores HTTP** (a nivel del batch entero):

| Código | Body | Causa |
|---|---|---|
| 400 | `{ "error": "Invalid request", "details": {...} }` | falla Zod (incluye batch > 500 ops, opId no UUID, op no en enum, etc.) |
| 401 | `{ "error": "unauthorized", "message": "..." }` | bearer inválido |
| 403 | `{ "error": "Device mismatch" }` | `body.deviceId !== JWT.deviceId` |

**Side effects**: `sync_devices.lastPushedAt = serverTime`. Por cada op `applied`, una fila en `sync_operation_log`.

---

## 5. Catálogo

### 5.1 `GET /api/mobile/catalog`

Devuelve el catálogo completo (categorías de gastos, grupos musculares, etc.) — items del sistema (`isSystem=true, userId=null`) más los del usuario.

**Headers**:
- `Authorization: Bearer <accessToken>` (obligatorio).
- `If-None-Match: "<etag-previo>"` (opcional, recomendado).

**Request body**: ninguno (es GET).

**Response 200** (cuando ETag no coincide o no se envió):

```json
{
  "etag": "\"a3f2c1b0e9d8...\"",
  "items": [
    {
      "id": "clcatfood",
      "catalogType": "transaction_category",
      "name": "Alimentación",
      "slug": "food",
      "parentId": null,
      "level": 0,
      "icon": "🍽️",
      "color": "#4caf50",
      "sortOrder": 0,
      "isSystem": true,
      "userId": null,
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

Ordenado por `(catalogType ASC, sortOrder ASC, name ASC)`.

**Response 304 Not Modified** (cuando `If-None-Match` coincide):
- Sin body.
- Header `ETag: "<etag>"` presente.
- Header `Cache-Control: private, no-cache`.

**Cómo calcular el ETag**: `sha1(MAX(updatedAt) en ms)`, entre comillas dobles. El cliente solo lo guarda y reenvía verbatim — **incluyendo las comillas dobles**.

**Errores**: solo 401 (middleware).

---

## 6. JWT — claims y ciclo de vida

Library: `jose` (HS256).
Definido en `code/lib/auth/mobile-jwt.ts`.

| Aspecto | Access token | Refresh token |
|---|---|---|
| `alg` | `HS256` | `HS256` |
| `iss` | `dashboard-mobile` | `dashboard-mobile` |
| `aud` | `mobile-access` | `mobile-refresh` |
| `sub` | `userId` | `userId` |
| Vida útil | 15 min (`900_000` ms) | 60 días (`5_184_000_000` ms) |
| Claims custom | `userId`, `deviceId` | `userId`, `deviceId`, `tokenFamily` |
| Estándar JWT | `iat`, `exp` (auto) | `iat`, `exp` (auto) |
| Secret | `HMAC(NEXTAUTH_SECRET || ":" || MOBILE_JWT_SALT)` | mismo |

> 🔒 **Aislamiento web/móvil**: el secret deriva uniendo `NEXTAUTH_SECRET` con `MOBILE_JWT_SALT`. Esto garantiza que un cookie de NextAuth **no** valida como token móvil ni viceversa, aunque ambos usen el mismo proceso.

**Nunca** valides JWTs en el cliente — solo léelos para conocer `accessTokenExpiresAt` y decidir cuándo refrescar. La verificación criptográfica vive en el server.

### Estados del dispositivo (`sync_devices`)

| Estado | Cómo se llega | Efecto en JWT |
|---|---|---|
| Activo | Tras `login` exitoso. `revokedAt=NULL`, `currentTokenFamily=<uuid>`. | Tokens válidos hasta su `exp`. |
| Revocado por logout | `POST /logout`. `revokedAt=now`, `currentTokenFamily=NULL`. | Cualquier request con cualquier token de este device → 401 `Device revoked`. |
| Revocado por reuse | Refresh con `tokenFamily` viejo. | Idem. Solo recuperable con login nuevo. |

---

## 7. CORS

Inyectado en `code/next.config.ts` para `/api/mobile/:path*`:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Authorization, Content-Type, If-None-Match
Access-Control-Max-Age: 86400
```

Cada route exporta un handler `OPTIONS` que responde **204 No Content** sin body — el cliente probablemente no lo verá si OkHttp maneja preflight transparentemente, pero existe para cuando WebView/Origin no-null hace preflight real.

`Access-Control-Allow-Credentials` **no se setea** (no aplica con `Origin: *`). El cliente nativo debe enviar el bearer en `Authorization`, no en cookies.

---

## 8. Convenciones de tipos

### Timestamps

El backend mezcla dos representaciones — **es intencional**:

| Contexto | Formato | Ejemplo |
|---|---|---|
| `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `since`, `clientTime`, `serverTime`, `clientUpdatedAt`, `serverUpdatedAt`, `nextCursor.updatedAt`, `device.registeredAt` | **int epoch ms (number)** | `1729460300000` |
| Campos de modelos Prisma dentro de `data` y `upserts[]` (`createdAt`, `updatedAt`, `deletedAt`, `date`, etc.) | **string ISO-8601 UTC** | `"2026-04-20T10:30:00.000Z"` |

Regla mnemotécnica: **wrapper de transporte → Long ms**, **payload de modelo → String ISO**.

En Kotlin: deserializar como `Long` para epoch ms, como `Instant.parse(...)` para ISO. No mezclar.

### IDs

- `userId`, `serverId` (workouts, etc.): **CUID** (`cm...` 24 chars). Generados por Prisma.
- `deviceId`, `opId`, `parentRef.opId`: **UUID v4** (`xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`). Generados por el cliente.
- `localId`: **arbitrario string del cliente** — el server no lo persiste, solo lo aceptamos en el shape (informativo para tu reconciliación local).

### Casing

- Top-level fields y model fields: **camelCase** (`createdAt`, `userId`, `nextCursor`).
- Nombres de entidades en URL/body de sync: **snake_case** (`exercise_set`, `food_item`, `time_log`, `family_member`, `cardio_session`, `nutrition_goal`, `financial_account`, `credit_card`).

Esta inconsistencia existe porque las entidades son strings de dominio (catalog-like), mientras los campos siguen la convención TypeScript del backend.

### Nullability

JSON respeta nullability literal: `null` aparece como `null` (no se omite el campo). Tu deserializador debe permitir nullable en los campos marcados como tal en `DATABASE_SCHEMA.md`.

---

## 9. Lo que NO está implementado todavía

Para evitar que el cliente Android codifique contra fantasmas, lista explícita de lo que **no existe** hoy:

| Feature | Estado |
|---|---|
| Rate limiting / 429 | ❌ no hay límites de tasa. No esperar `Retry-After`. |
| Header `X-Client` | ❌ no se valida. Identidad del cliente va por JWT + `platform`/`appVersion` del login. |
| Header `X-Request-Id` | ❌ no se loguea ni se requiere. |
| Compresión gzip/br | ⚠️ depende del proxy (Cloudflare). El server Next no la fuerza. Cliente debe aceptar `Content-Encoding: gzip`. |
| Streaming/chunked responses | ❌ todos los responses son JSON único. |
| Push notifications | ❌ fuera de scope MVP. |
| WebSockets / long-poll | ❌ sync es exclusivamente request-response. |
| Endpoint `/health` para mobile | ❌ usar reachability del cliente. |
| Versionado en URL (`/v1/`) | ❌ no hay; cambios breaking se versionarán cuando llegue el primero. |
| Paginación en `/catalog` | ❌ catálogo se trae completo siempre (ETag mitiga el costo). |

Cuando alguno de estos se implemente, este documento se actualizará y el agente Android deberá revisarlo.

---

## Anexo A — Tabla compacta de status codes

| Endpoint | 200 | 304 | 400 | 401 | 403 | 404 |
|---|---|---|---|---|---|---|
| `POST /auth/login` | ✅ | — | JSON inválido / Zod | credenciales malas | email no verificado (prod) | — |
| `POST /auth/refresh` | ✅ | — | body inválido | token malo / device revoked / reuse | — | — |
| `POST /auth/logout` | ✅ | — | — | bearer inválido | — | — |
| `GET /auth/me` | ✅ | — | — | bearer inválido | — | usuario eliminado |
| `POST /sync/pull` | ✅ | — | Zod | bearer inválido | device mismatch | — |
| `POST /sync/push` | ✅ (con conflicts/rejects internos) | — | Zod (incl. > 500 ops) | bearer inválido | device mismatch | — |
| `GET /catalog` | ✅ | ETag match | — | bearer inválido | — | — |

Cualquier 5xx debe tratarse como transitorio reintentable con backoff exponencial. Cualquier otro código no listado es un bug — abrir issue.
