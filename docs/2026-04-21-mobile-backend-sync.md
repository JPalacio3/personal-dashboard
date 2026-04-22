# Mobile Backend Sync — implementation report

**Branch:** `feature/mobile-backend-sync`
**Base:** `main`
**Status:** ready for PR
**Date:** 2026-04-21

## Objetivo

Habilitar sincronización offline-first para una app móvil KMM sin tocar la
autenticación web (NextAuth). Todos los endpoints nuevos viven bajo
`/api/mobile/*` con su propio canal JWT.

## Alcance entregado

### Schema (migration `20260421153851_mobile_sync_setup`)

- Nuevas tablas: `sync_devices`, `sync_operation_log`.
- Columna `deletedAt` + índices `(scope, updatedAt)` y `(scope, deletedAt)`
  en 16 tablas MVP: `workouts`, `cardio_sessions`, `exercises`,
  `exercise_sets`, `workout_progress`, `meals`, `food_items`,
  `nutrition_goals`, `financial_accounts`, `credit_cards`, `transactions`,
  `budgets`, `family_members`, `time_logs`, `events`, `reminders`.
- `exercise_sets` y `workout_progress` recibieron `updatedAt` (antes no lo
  tenían) con default `CURRENT_TIMESTAMP` para backfill.
- Cambios aditivos únicamente — contenedor web en producción no se rompe.

### Módulo JWT móvil (`code/lib/auth/`)

- `mobile-jwt.ts`: sign/verify access (15 min) + refresh (60 días) con
  `jose` HS256. Secret derivado de `HMAC(NEXTAUTH_SECRET + ":" + MOBILE_JWT_SALT)`
  → tokens mobile son **unverifiables** por NextAuth y viceversa.
- `mobile-middleware.ts`: `requireMobileAuth` extrae Bearer, verifica el
  JWT y chequea `SyncDevice.revokedAt` antes de aceptar. `handleMobileAuth`
  envuelve handlers y devuelve 401 en `UnauthorizedError`.
- `errors.ts`: `UnauthorizedError`, `ForbiddenError`.

### Endpoints (`code/app/api/mobile/`)

| Ruta | Método | Descripción |
|------|--------|-------------|
| `/auth/login` | POST | bcrypt verify → upsert `SyncDevice` con `tokenFamily` nuevo → access+refresh |
| `/auth/refresh` | POST | rota `tokenFamily`, revoca device en reuse detection |
| `/auth/logout` | POST | `SyncDevice.revokedAt = now`, `currentTokenFamily = null` |
| `/auth/me` | GET | usuario actual del access token |
| `/sync/pull` | POST | cursor delta (`updatedAt > since`), emite tombstones |
| `/sync/push` | POST | idempotencia vía `sync_operation_log`, LWW por `updatedAt` |
| `/catalog` | GET | catálogo de sistema + usuario con ETag (304 en `If-None-Match`) |

Todas las rutas exponen `OPTIONS` (204) para preflight CORS.

### CORS (`next.config.ts`)

`/api/mobile/:path*` emite:
- `Access-Control-Allow-Origin: *` (apps nativas no envían Origin — seguridad la aporta el JWT)
- `Allow-Methods: GET, POST, OPTIONS`
- `Allow-Headers: Authorization, Content-Type, If-None-Match`
- `Max-Age: 86400`

### Dependencias

- `jose ^6.2.2` añadido como dependencia runtime (ya instalado en commit `e1ed906`).

### Docs

- `docs/mobile/ENV.md` — documenta `MOBILE_JWT_SALT` (generación, rotación).
- `docs/mobile/BACKEND_IMPLEMENTATION.md` — plan original de 6 fases.
- `docs/mobile/ANDROID_IMPLEMENTATION.md` — plan del cliente KMM.

## Variables de entorno nuevas

| Var | Dónde | Obligatoria |
|-----|-------|-------------|
| `MOBILE_JWT_SALT` | `code/.env.local`, `code/.env.production` | **Sí** — faltante causa `Error("NEXTAUTH_SECRET y MOBILE_JWT_SALT deben estar definidos")` |

Entrada en `.env.example` pendiente: se añadirá cuando PR #24 merge a main y
esta rama se rebase.

## Validación (dev, 2026-04-21)

### tsc + build

```
npx tsc --noEmit    → EXIT=0
npm run build       → EXIT=0 (7 rutas /api/mobile/* compiladas como dynamic)
```

### Smoke end-to-end (usuario efímero creado y eliminado)

| # | Request | Resultado |
|---|---------|-----------|
| 1 | `POST /auth/login` (happy) | 200, access+refresh+user+device |
| 2 | `GET /auth/me` | 200, user object |
| 3 | `POST /sync/pull` (since=0, 3 entities) | 200, buckets vacíos |
| 4 | `POST /sync/push` (workout upsert) | 200, `status: applied`, serverId asignado |
| 5 | `GET /catalog` | 200, `ETag: "..."`, `Cache-Control: private, no-cache` |
| 6 | `GET /catalog` con `If-None-Match` | **304** |
| 7 | `POST /auth/refresh` (válido) | 200, nuevo par rotado |
| 8 | `POST /auth/refresh` (refresh viejo) | **401** reuse detection |
| 9 | `POST /auth/refresh` (refresh nuevo post-revocación) | **401** device revoked |
| 10 | `GET /auth/me` con access original | **401** middleware bloquea por `revokedAt` |

### Negativos

| Request | Resultado |
|---------|-----------|
| `POST /sync/pull` sin Bearer | 401 |
| `POST /sync/pull` con Bearer inválido | 401 |
| `POST /auth/login` con body vacío | 400 Zod validation |
| `OPTIONS /sync/pull` | 204 + CORS headers |

### Regresión web (NextAuth)

| Request | Resultado |
|---------|-----------|
| `GET /login` | 200 |
| `GET /api/auth/session` | 200 |
| `GET /dashboard` (sin sesión) | 307 → `/login` |

### Estado de DB post-smoke

- `audit_logs`: 1 entrada `LOGIN` con `metadata.source = "mobile"`.
- `sync_devices`: 1 fila con `revokedAt` set + `currentTokenFamily = null`
  (correcto tras reuse detection).
- `sync_operation_log`: 1 fila linkeando `opId → serverId` (idempotencia).
- Workout creado vía push quedó persistido en DB.

Data de prueba eliminada al finalizar (ver commit de este branch).

## Desviaciones del plan original

1. **Audit logger**: el plan llamaba `logAudit(...)` con firma
   `{ userId, action, metadata, ipAddress, userAgent }`. El codebase real
   exporta `createAuditLog({ userId, action, metadata })` y lee IP/UA
   desde `next/headers`. Ajustadas las 4 llamadas.
2. **Ownership en push**: añadido `isOwnedByUser()` que camina la cadena de
   parents (workout→userId, exercise→workout→userId, etc.). El plan asumía
   que Prisma validaría el scope por sí solo; no lo hace cuando el cliente
   provee un `serverId` directo.
3. **Parent-ref resolution**: implementado el mapeo `opId → serverId` en
   batch para que creates encadenados (workout + exercise + exercise_set en
   una sola push) funcionen antes del primer round-trip.
4. **OPTIONS por ruta**: se añadió `export function OPTIONS()` a las 7
   rutas usando helper `lib/http/mobile-cors.ts`; sin esto Next.js
   respondería 405 a preflights.
5. **Tests unitarios**: diferidos a PR posterior (codebase sin framework
   de tests instalado). Cubierto manualmente con curl en este reporte.

## Próximos pasos

1. Merge PR #24 → rebase de `feature/mobile-backend-sync` sobre `main`.
2. Añadir `MOBILE_JWT_SALT=""` a `code/.env.example` en la rebase.
3. Generar `MOBILE_JWT_SALT` en `code/.env.production` antes de
   `make prod-build`.
4. PR follow-up: instalar `vitest` y escribir tests para el módulo mobile.
5. Consumir los endpoints desde el cliente KMM (plan en
   `docs/mobile/ANDROID_IMPLEMENTATION.md`).
