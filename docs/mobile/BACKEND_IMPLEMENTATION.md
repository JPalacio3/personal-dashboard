# Backend: Habilitación de app móvil (Next.js + Prisma + PostgreSQL)

> **Audiencia**: agente con las mismas capacidades que el autor, que trabajará en `/home/badfaceserverlap/personal-dashboard/code/` para añadir soporte a la app móvil KMM. El documento Android correspondiente es `ANDROID_IMPLEMENTATION.md`.
>
> **Principio rector**: la web actual (NextAuth + cookies + 47 API routes) **NO DEBE ROMPERSE**. Toda la capa móvil vive bajo `/api/mobile/*` con su propio sistema JWT (audience distinta). Al final de cada fase hay un checklist de validación que es obligatorio antes de avanzar.
>
> **Stack actual confirmado**: Next.js 16 + React 19.2 + Prisma 5.22 + PostgreSQL 15 + NextAuth 5.x (credentials provider, JWT 30 días, cookies HttpOnly). Deploy Docker en puerto 3003 (`make prod`), dev en `:3000` (`npm run dev`).

---

## Índice

- [Pre-requisitos](#pre-requisitos)
- [Fase 0 — Setup y dependencias](#fase-0--setup-y-dependencias-30-min)
- [Fase 1 — Schema Prisma + migración](#fase-1--schema-prisma--migración-1-2-h)
- [Fase 2 — Módulo JWT móvil](#fase-2--módulo-jwt-móvil-2-3-h)
- [Fase 3 — Endpoints de autenticación](#fase-3--endpoints-de-autenticación-3-4-h)
- [Fase 4 — Endpoints de sincronización](#fase-4--endpoints-de-sincronización-4-6-h)
- [Fase 5 — Catálogo + CORS + env](#fase-5--catálogo--cors--env-1-2-h)
- [Fase 6 — Regresión, docs y despliegue](#fase-6--regresión-docs-y-despliegue-1-2-h)
- [Rollback plan](#rollback-plan)
- [Anexo A — Shapes de API](#anexo-a--shapes-de-api)

---

## Pre-requisitos

Antes de empezar:

```bash
# 1. Estar en la raíz del proyecto
cd /home/badfaceserverlap/personal-dashboard

# 2. Verificar que la app web funciona hoy
make down
make dev                           # Solo DB+Redis
cd code && npm run dev             # App en :3000
# → abrir http://localhost:3000/login, iniciar sesión con credenciales existentes
# → detener con Ctrl-C cuando esté confirmado

# 3. Branch nueva desde main
git checkout main
git pull origin main
git checkout -b feature/mobile-backend-sync

# 4. Backup de DB antes de cualquier migración
make backup
# verificar: ls -la backups/ — archivo nuevo con fecha de hoy

# 5. Generar MOBILE_JWT_SALT y añadirlo al .env.local
openssl rand -hex 32
# → copiar el hex (64 chars) y pegarlo en code/.env.local como:
#   MOBILE_JWT_SALT="el-hex-generado"
```

Verificación previa de `.env.local`:

```bash
grep -E '^(NEXTAUTH_SECRET|DATABASE_URL|MOBILE_JWT_SALT)=' code/.env.local
# Debe mostrar las 3 vars (MOBILE_JWT_SALT recién añadida)
```

---

## Fase 0 — Setup y dependencias (30 min)

### Objetivo

Añadir la dependencia `jose` para firmar/verificar JWTs móviles de forma independiente de NextAuth. NextAuth 5 ya usa `jose` transitivamente, pero no lo expone como import público — necesitamos declararlo explícitamente.

### Cambios

```bash
cd code
npm install jose
```

Verificar `package.json`:

```bash
grep '"jose"' package.json
# → debería aparecer en dependencies (versión ^5.x o superior)
```

### Validación Fase 0

- [ ] `cd code && npm run build` → completa sin errores nuevos
- [ ] `cd code && npx tsc --noEmit` → sin errores
- [ ] `node -e "console.log(require('jose').SignJWT)"` → imprime `[class SignJWT]`
- [ ] La web sigue compilando y corriendo: `npm run dev` y abrir `/login` sin errores de consola

---

## Fase 1 — Schema Prisma + migración (1-2 h)

### Objetivo

1. Añadir los modelos `SyncDevice` y `SyncOperationLog` para tracking de dispositivos y operaciones móviles.
2. Añadir columna `deletedAt` (soft delete) a las 16 tablas que la app móvil sincronizará (necesario para tombstones en pull incremental).
3. Añadir índices `(userId, updatedAt)` y `(userId, deletedAt)` para que el delta-pull sea eficiente sin full scans.

### Archivos afectados

- `code/prisma/schema.prisma` (modificar)
- `code/prisma/migrations/YYYYMMDDHHMMSS_mobile_sync_setup/migration.sql` (se genera, luego se edita)

### Paso 1.1 — Añadir modelos nuevos a `schema.prisma`

Añadir al final del archivo (justo antes de las `enum` o donde convenga, manteniendo orden alfabético):

```prisma
// === Mobile sync models ===

model SyncDevice {
  id                  String    @id              // UUID v4 generado en el cliente
  userId              String
  platform            String                     // "android" | "ios"
  deviceName          String?
  appVersion          String?
  userAgent           String?
  currentTokenFamily  String?                    // rotación refresh tokens
  lastSyncAt          DateTime?
  lastPushedAt        DateTime?
  lastLoginAt         DateTime  @default(now())
  revokedAt           DateTime?
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([userId, revokedAt])
  @@map("sync_devices")
}

model SyncOperationLog {
  opId       String   @id
  deviceId   String
  serverId   String?
  appliedAt  DateTime @default(now())
  @@index([deviceId, appliedAt])
  @@map("sync_operation_log")
}
```

Añadir en el modelo `User` (dentro del bloque) la relación inversa:

```prisma
  syncDevices SyncDevice[]
```

### Paso 1.2 — Añadir `deletedAt` y 2 índices a las tablas MVP

Tablas afectadas (verificar nombres exactos en el schema actual):

- Gym: `Workout`, `CardioSession`, `Exercise`, `ExerciseSet`, `WorkoutProgress`
- Nutrition: `Meal`, `FoodItem`, `NutritionGoal`
- Finance: `FinancialAccount`, `CreditCard`, `Transaction`, `Budget`
- Family: `FamilyMember`, `TimeLog`, `Event`, `Reminder`

Para cada una, añadir dentro del bloque del modelo:

```prisma
  deletedAt DateTime?

  @@index([userId, updatedAt])
  @@index([userId, deletedAt])
```

**IMPORTANTE**:
- Si la tabla no tiene `updatedAt` aún, añadirlo: `updatedAt DateTime @updatedAt`.
- Las tablas anidadas (ej. `ExerciseSet` no tiene `userId` directo) necesitan scopeo via relación. Para estas, el índice se ajusta:
  - `ExerciseSet`: `@@index([exerciseId, updatedAt])` y `@@index([exerciseId, deletedAt])`.
  - `FoodItem`: `@@index([mealId, updatedAt])` y `@@index([mealId, deletedAt])`.
  - `TimeLog` y `Event`: verificar — si tienen `familyMemberId`, usar ese; si también tienen `userId`, preferir `userId`.
  - `CardioSession`: `@@index([workoutId, updatedAt])`.

Antes de generar la migración, ejecutar:

```bash
cd code
grep -n "updatedAt" prisma/schema.prisma | head -50
# → verificar que cada tabla MVP tiene updatedAt. Añadir donde falte.
```

### Paso 1.3 — Generar y editar la migración

```bash
cd code
npx prisma migrate dev --name mobile_sync_setup
# → genera archivo: prisma/migrations/YYYYMMDDHHMMSS_mobile_sync_setup/migration.sql
```

**Editar manualmente el `migration.sql`** para cambiar cada `CREATE INDEX` de las 16 tablas (no los de `sync_devices`/`sync_operation_log`, que son tablas nuevas) a `CREATE INDEX CONCURRENTLY` — evita locks en producción cuando se aplique a una DB con datos.

Patrón a aplicar línea por línea:

```sql
-- ANTES (lo que Prisma genera)
CREATE INDEX "Workout_userId_updatedAt_idx" ON "workouts"("userId", "updatedAt");

-- DESPUÉS (manual)
CREATE INDEX CONCURRENTLY "Workout_userId_updatedAt_idx" ON "workouts"("userId", "updatedAt");
```

**Nota**: `CREATE INDEX CONCURRENTLY` no puede ejecutarse dentro de una transacción. Si Prisma envuelve toda la migración en `BEGIN/COMMIT`, hay dos opciones:

1. **Opción A (preferida)**: dividir la migración en dos archivos, uno "transactional" (tablas y columnas) y otro "post-deploy" con los `CREATE INDEX CONCURRENTLY` ejecutados manualmente vía `psql`.
2. **Opción B (pragmática, dado el tamaño pequeño de la DB personal/familiar)**: dejar `CREATE INDEX` sin `CONCURRENTLY`. Las tablas tienen pocas filas (ej. 300 workouts, 3000 transactions por usuario; ~5 usuarios) y el lock dura &lt;1 s. Aceptable fuera de hora pico.

Para el MVP personal, **usar Opción B**: ejecutar la migración normal. Si en el futuro crece la base de usuarios, migrar a Opción A.

```bash
# Aplicar migración (ya la aplicó migrate dev automáticamente):
npx prisma migrate status
# → debería mostrar la nueva migración aplicada
```

### Paso 1.4 — Regenerar Prisma Client

```bash
cd code
npx prisma generate
```

### Validación Fase 1

- [ ] `cd code && npx prisma migrate status` → todas las migraciones aplicadas, sin pendientes
- [ ] `cd code && npx tsc --noEmit` → sin errores (si los hay, es porque algún archivo TS usa propiedades que no reconoce; ajustar tipos)
- [ ] Verificar tablas en DB:
  ```bash
  make db-shell
  # dentro de psql:
  \d sync_devices
  \d sync_operation_log
  \d workouts
  # → verificar que workouts tiene columnas deleted_at e índice workouts_user_updated
  \di *updated*
  # → debe listar varios índices con "updated_at"
  \q
  ```
- [ ] La web sigue funcionando: `cd code && npm run dev` + login exitoso en `http://localhost:3000/login`
- [ ] No hay error en consola al abrir el dashboard

---

## Fase 2 — Módulo JWT móvil (2-3 h)

### Objetivo

Implementar la firma y verificación de JWTs para la app móvil, completamente separados de NextAuth. Usamos **dos audiences distintas** (`mobile-access` y `mobile-refresh`) y un salt dedicado (`MOBILE_JWT_SALT`) para impedir cualquier cruce con tokens web.

### Archivos nuevos

- `code/lib/auth/mobile-jwt.ts`
- `code/lib/auth/mobile-middleware.ts`
- `code/lib/auth/errors.ts` (si no existe, crear `UnauthorizedError`)
- `code/__tests__/lib/auth/mobile-jwt.test.ts`

### Archivos modificados

- `code/lib/auth/utils.ts` (solo si `requireAuth` no tiene ya un helper paralelo; no se mezclan web y mobile)

### Paso 2.1 — `code/lib/auth/mobile-jwt.ts`

```ts
import { SignJWT, jwtVerify, type JWTPayload } from "jose"

const ACCESS_AUDIENCE = "mobile-access"
const REFRESH_AUDIENCE = "mobile-refresh"
const ISSUER = "dashboard-mobile"

const ACCESS_EXPIRATION = "15m"
const REFRESH_EXPIRATION = "60d"

function getSecret(): Uint8Array {
  const nextAuth = process.env.NEXTAUTH_SECRET
  const salt = process.env.MOBILE_JWT_SALT
  if (!nextAuth || !salt) {
    throw new Error("NEXTAUTH_SECRET y MOBILE_JWT_SALT deben estar definidos")
  }
  // Secret derivado: HMAC del NextAuth secret con el salt móvil,
  // asegura que un token mobile NUNCA se verifica como web y viceversa.
  return new TextEncoder().encode(`${nextAuth}:${salt}`)
}

export interface MobileAccessClaims extends JWTPayload {
  userId: string
  deviceId: string
}

export interface MobileRefreshClaims extends JWTPayload {
  userId: string
  deviceId: string
  tokenFamily: string
}

export async function signMobileAccessToken(claims: {
  userId: string
  deviceId: string
}): Promise<string> {
  return new SignJWT({ userId: claims.userId, deviceId: claims.deviceId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(ACCESS_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_EXPIRATION)
    .sign(getSecret())
}

export async function signMobileRefreshToken(claims: {
  userId: string
  deviceId: string
  tokenFamily: string
}): Promise<string> {
  return new SignJWT({
    userId: claims.userId,
    deviceId: claims.deviceId,
    tokenFamily: claims.tokenFamily,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(REFRESH_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(REFRESH_EXPIRATION)
    .sign(getSecret())
}

export async function verifyMobileAccessToken(
  token: string
): Promise<MobileAccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience: ACCESS_AUDIENCE,
    })
    if (typeof payload.userId !== "string" || typeof payload.deviceId !== "string") {
      return null
    }
    return payload as MobileAccessClaims
  } catch {
    return null
  }
}

export async function verifyMobileRefreshToken(
  token: string
): Promise<MobileRefreshClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience: REFRESH_AUDIENCE,
    })
    if (
      typeof payload.userId !== "string" ||
      typeof payload.deviceId !== "string" ||
      typeof payload.tokenFamily !== "string"
    ) {
      return null
    }
    return payload as MobileRefreshClaims
  } catch {
    return null
  }
}

export const MOBILE_JWT_CONSTANTS = {
  ACCESS_AUDIENCE,
  REFRESH_AUDIENCE,
  ISSUER,
  ACCESS_EXPIRATION,
  REFRESH_EXPIRATION,
}
```

### Paso 2.2 — `code/lib/auth/errors.ts`

Si ya existe un archivo de errores en `/lib/auth/`, extender ahí. Si no, crear:

```ts
export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message)
    this.name = "UnauthorizedError"
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message)
    this.name = "ForbiddenError"
  }
}
```

### Paso 2.3 — `code/lib/auth/mobile-middleware.ts`

```ts
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { verifyMobileAccessToken } from "./mobile-jwt"
import { UnauthorizedError } from "./errors"

export interface MobileAuthContext {
  userId: string
  deviceId: string
}

/**
 * Extrae `Authorization: Bearer <jwt>` del request, verifica el JWT (audience mobile-access),
 * valida que el dispositivo sigue activo (no revocado), y retorna el contexto.
 *
 * Lanza UnauthorizedError si cualquier paso falla. El caller debe capturarlo y devolver 401.
 */
export async function requireMobileAuth(req: NextRequest): Promise<MobileAuthContext> {
  const header = req.headers.get("authorization")
  if (!header?.startsWith("Bearer ")) {
    throw new UnauthorizedError("Missing Bearer token")
  }
  const token = header.slice(7).trim()
  if (!token) throw new UnauthorizedError("Empty token")

  const claims = await verifyMobileAccessToken(token)
  if (!claims) throw new UnauthorizedError("Invalid or expired token")

  const device = await prisma.syncDevice.findUnique({
    where: { id: claims.deviceId },
    select: { userId: true, revokedAt: true },
  })

  if (!device || device.revokedAt || device.userId !== claims.userId) {
    throw new UnauthorizedError("Device not registered or revoked")
  }

  return { userId: claims.userId, deviceId: claims.deviceId }
}

/**
 * Wrapper que convierte UnauthorizedError en respuesta 401. Usar en route handlers:
 *
 *   export async function GET(req: NextRequest) {
 *     return handleMobileAuth(req, async ({ userId }) => {
 *       const data = await prisma.workout.findMany({ where: { userId } })
 *       return NextResponse.json(data)
 *     })
 *   }
 */
export async function handleMobileAuth<T>(
  req: NextRequest,
  handler: (ctx: MobileAuthContext) => Promise<NextResponse<T> | Response>
): Promise<NextResponse | Response> {
  try {
    const ctx = await requireMobileAuth(req)
    return handler(ctx)
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 })
    }
    throw err
  }
}
```

### Paso 2.4 — Tests `code/__tests__/lib/auth/mobile-jwt.test.ts`

```ts
import { describe, it, expect, beforeAll } from "vitest"
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  verifyMobileAccessToken,
  verifyMobileRefreshToken,
} from "@/lib/auth/mobile-jwt"

beforeAll(() => {
  process.env.NEXTAUTH_SECRET = "test-secret-abcdefgh12345678"
  process.env.MOBILE_JWT_SALT = "test-salt-xyz-01234567890123456789"
})

describe("mobile-jwt", () => {
  it("signs and verifies an access token round-trip", async () => {
    const token = await signMobileAccessToken({ userId: "u1", deviceId: "d1" })
    const claims = await verifyMobileAccessToken(token)
    expect(claims).not.toBeNull()
    expect(claims!.userId).toBe("u1")
    expect(claims!.deviceId).toBe("d1")
  })

  it("rejects access token with wrong audience (refresh token)", async () => {
    const refresh = await signMobileRefreshToken({
      userId: "u1",
      deviceId: "d1",
      tokenFamily: "fam1",
    })
    const claims = await verifyMobileAccessToken(refresh)
    expect(claims).toBeNull()
  })

  it("refresh token has tokenFamily", async () => {
    const token = await signMobileRefreshToken({
      userId: "u1",
      deviceId: "d1",
      tokenFamily: "family-abc",
    })
    const claims = await verifyMobileRefreshToken(token)
    expect(claims!.tokenFamily).toBe("family-abc")
  })

  it("rejects tampered token", async () => {
    const token = await signMobileAccessToken({ userId: "u1", deviceId: "d1" })
    const tampered = token.slice(0, -3) + "aaa"
    expect(await verifyMobileAccessToken(tampered)).toBeNull()
  })

  it("rejects token signed with different salt (proves isolation from web)", async () => {
    const token = await signMobileAccessToken({ userId: "u1", deviceId: "d1" })
    // Cambiar salt en runtime (simula un token web que NO tiene el MOBILE_JWT_SALT)
    const originalSalt = process.env.MOBILE_JWT_SALT
    process.env.MOBILE_JWT_SALT = "different-salt"
    expect(await verifyMobileAccessToken(token)).toBeNull()
    process.env.MOBILE_JWT_SALT = originalSalt
  })
})
```

### Validación Fase 2

- [ ] `cd code && npm test -- mobile-jwt` → todos los tests pasan en verde
- [ ] `cd code && npx tsc --noEmit` → sin errores
- [ ] Prueba manual de audience mismatch:
  ```bash
  cd code
  node -e "
    require('dotenv').config({ path: '.env.local' });
    (async () => {
      const { signMobileAccessToken, verifyMobileRefreshToken } = await import('./lib/auth/mobile-jwt.ts');
      const t = await signMobileAccessToken({ userId: 'u', deviceId: 'd' });
      console.log('Access token verified as refresh:', await verifyMobileRefreshToken(t));
      // → debe imprimir: null
    })();
  "
  ```
  *(Nota: si el runtime de Next requiere ts-node, usar un script `.mjs` que importe la versión compilada o simplemente confiar en el test suite)*
- [ ] Web sigue intacta: `npm run dev` + login web funciona sin cambios

---

## Fase 3 — Endpoints de autenticación (3-4 h)

### Objetivo

Exponer 4 endpoints bajo `/api/mobile/auth/*`:

1. `POST /api/mobile/auth/login` — credenciales → par de tokens (access + refresh) + datos de usuario
2. `POST /api/mobile/auth/refresh` — refresh token → nuevo par rotado (con detección de reuso)
3. `POST /api/mobile/auth/logout` — marca el `SyncDevice.revokedAt`, invalida refresh tokens
4. `GET /api/mobile/auth/me` — devuelve el usuario del access token (valida sesión al abrir app)

### Archivos nuevos

- `code/app/api/mobile/auth/login/route.ts`
- `code/app/api/mobile/auth/refresh/route.ts`
- `code/app/api/mobile/auth/logout/route.ts`
- `code/app/api/mobile/auth/me/route.ts`
- `code/lib/validations/mobile-auth.ts`
- `code/__tests__/api/mobile/auth/login.test.ts`
- `code/__tests__/api/mobile/auth/refresh.test.ts`
- `code/__tests__/api/mobile/auth/logout.test.ts`

### Paso 3.1 — `code/lib/validations/mobile-auth.ts`

```ts
import { z } from "zod"

export const MobileLoginRequest = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceId: z.string().uuid(),
  deviceName: z.string().min(1).max(100).optional(),
  platform: z.enum(["android", "ios"]),
  appVersion: z.string().min(1).max(20),
  userAgent: z.string().max(500).optional(),
})
export type MobileLoginRequest = z.infer<typeof MobileLoginRequest>

export const MobileRefreshRequest = z.object({
  refreshToken: z.string().min(1),
})
export type MobileRefreshRequest = z.infer<typeof MobileRefreshRequest>

export const MobileLoginResponse = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  accessTokenExpiresAt: z.number().int(),
  refreshTokenExpiresAt: z.number().int(),
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    name: z.string().nullable(),
    role: z.string(),
  }),
  device: z.object({
    id: z.string().uuid(),
    registeredAt: z.number().int(),
  }),
})
export type MobileLoginResponse = z.infer<typeof MobileLoginResponse>
```

### Paso 3.2 — `code/app/api/mobile/auth/login/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server"
import { compare } from "bcryptjs"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/db/prisma"
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  MOBILE_JWT_CONSTANTS,
} from "@/lib/auth/mobile-jwt"
import { MobileLoginRequest } from "@/lib/validations/mobile-auth"
import { logAudit } from "@/lib/audit/logger"

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const parsed = MobileLoginRequest.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    )
  }
  const { email, password, deviceId, deviceName, platform, appVersion, userAgent } = parsed.data

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      password: true,
      name: true,
      role: true,
      emailVerified: true,
    },
  })
  if (!user || !user.password) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }
  const ok = await compare(password, user.password)
  if (!ok) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }
  if (process.env.NODE_ENV === "production" && !user.emailVerified) {
    return NextResponse.json({ error: "Email not verified" }, { status: 403 })
  }

  const tokenFamily = randomUUID()

  // Upsert dispositivo (cliente siempre provee el mismo deviceId por instalación)
  const now = new Date()
  const device = await prisma.syncDevice.upsert({
    where: { id: deviceId },
    create: {
      id: deviceId,
      userId: user.id,
      platform,
      deviceName: deviceName ?? null,
      appVersion,
      userAgent: userAgent ?? null,
      currentTokenFamily: tokenFamily,
      lastLoginAt: now,
    },
    update: {
      userId: user.id,        // soporta "re-login con otra cuenta" en el mismo device
      platform,
      deviceName: deviceName ?? null,
      appVersion,
      userAgent: userAgent ?? null,
      currentTokenFamily: tokenFamily,
      lastLoginAt: now,
      revokedAt: null,         // re-login "resucita" un device revocado
    },
  })

  const [accessToken, refreshToken] = await Promise.all([
    signMobileAccessToken({ userId: user.id, deviceId: device.id }),
    signMobileRefreshToken({ userId: user.id, deviceId: device.id, tokenFamily }),
  ])

  const accessTokenExpiresAt = Date.now() + 15 * 60 * 1000
  const refreshTokenExpiresAt = Date.now() + 60 * 24 * 60 * 60 * 1000

  await logAudit({
    userId: user.id,
    action: "LOGIN",
    metadata: { source: "mobile", deviceId: device.id, platform, appVersion },
    ipAddress: req.headers.get("x-forwarded-for") ?? "",
    userAgent: userAgent ?? "",
  })

  return NextResponse.json({
    accessToken,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    device: { id: device.id, registeredAt: device.createdAt.getTime() },
  })
}
```

### Paso 3.3 — `code/app/api/mobile/auth/refresh/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/db/prisma"
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  verifyMobileRefreshToken,
} from "@/lib/auth/mobile-jwt"
import { MobileRefreshRequest } from "@/lib/validations/mobile-auth"

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const parsed = MobileRefreshRequest.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
  const { refreshToken } = parsed.data

  const claims = await verifyMobileRefreshToken(refreshToken)
  if (!claims) {
    return NextResponse.json({ error: "Invalid refresh token" }, { status: 401 })
  }

  const device = await prisma.syncDevice.findUnique({
    where: { id: claims.deviceId },
    select: { userId: true, currentTokenFamily: true, revokedAt: true },
  })
  if (!device || device.revokedAt || device.userId !== claims.userId) {
    return NextResponse.json({ error: "Device not found or revoked" }, { status: 401 })
  }

  // Detección de reuso: si el tokenFamily del refresh NO coincide con
  // el currentTokenFamily del device, alguien está reusando un refresh viejo
  // → revocar toda la sesión del device.
  if (claims.tokenFamily !== device.currentTokenFamily) {
    await prisma.syncDevice.update({
      where: { id: claims.deviceId },
      data: { revokedAt: new Date(), currentTokenFamily: null },
    })
    return NextResponse.json(
      { error: "Refresh token reuse detected. Please log in again." },
      { status: 401 }
    )
  }

  // Rotar: nuevo tokenFamily y nuevo par
  const newFamily = randomUUID()
  await prisma.syncDevice.update({
    where: { id: claims.deviceId },
    data: { currentTokenFamily: newFamily },
  })

  const [accessToken, newRefreshToken] = await Promise.all([
    signMobileAccessToken({ userId: claims.userId, deviceId: claims.deviceId }),
    signMobileRefreshToken({
      userId: claims.userId,
      deviceId: claims.deviceId,
      tokenFamily: newFamily,
    }),
  ])

  return NextResponse.json({
    accessToken,
    refreshToken: newRefreshToken,
    accessTokenExpiresAt: Date.now() + 15 * 60 * 1000,
    refreshTokenExpiresAt: Date.now() + 60 * 24 * 60 * 60 * 1000,
  })
}
```

### Paso 3.4 — `code/app/api/mobile/auth/logout/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { logAudit } from "@/lib/audit/logger"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    await prisma.syncDevice.update({
      where: { id: deviceId },
      data: { revokedAt: new Date(), currentTokenFamily: null },
    })
    await logAudit({
      userId,
      action: "LOGOUT",
      metadata: { source: "mobile", deviceId },
      ipAddress: req.headers.get("x-forwarded-for") ?? "",
      userAgent: req.headers.get("user-agent") ?? "",
    })
    return NextResponse.json({ success: true })
  })
}
```

### Paso 3.5 — `code/app/api/mobile/auth/me/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, image: true },
    })
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return NextResponse.json({ user })
  })
}
```

### Paso 3.6 — Tests

Usar Vitest + `next/server` mock o `node-mocks-http`. Ejemplo minimal de `login.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPOST } from "@/app/api/mobile/auth/login/route"
import { prisma } from "@/lib/db/prisma"
import { hash } from "bcryptjs"

let testUser: { id: string; email: string }

beforeAll(async () => {
  const email = `mobile-test-${Date.now()}@example.com`
  const user = await prisma.user.create({
    data: {
      email,
      password: await hash("correctPassword123", 12),
      name: "Mobile Tester",
      emailVerified: new Date(),
    },
  })
  testUser = { id: user.id, email }
})

afterAll(async () => {
  await prisma.syncDevice.deleteMany({ where: { userId: testUser.id } })
  await prisma.user.delete({ where: { id: testUser.id } })
})

function makeReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/mobile/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

describe("POST /api/mobile/auth/login", () => {
  it("returns 200 with tokens on valid credentials", async () => {
    const res = await loginPOST(
      makeReq({
        email: testUser.email,
        password: "correctPassword123",
        deviceId: "550e8400-e29b-41d4-a716-446655440000",
        platform: "android",
        appVersion: "1.0.0",
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.accessToken).toBeTruthy()
    expect(json.refreshToken).toBeTruthy()
    expect(json.user.id).toBe(testUser.id)
  })

  it("returns 401 on wrong password", async () => {
    const res = await loginPOST(
      makeReq({
        email: testUser.email,
        password: "wrong",
        deviceId: "550e8400-e29b-41d4-a716-446655440001",
        platform: "android",
        appVersion: "1.0.0",
      })
    )
    expect(res.status).toBe(401)
  })

  it("returns 400 on invalid payload", async () => {
    const res = await loginPOST(makeReq({ email: "not-email" }))
    expect(res.status).toBe(400)
  })
})
```

Replicar patrón para `refresh.test.ts` (incluyendo caso de **reuso detectado**: enviar un refresh con tokenFamily viejo después de rotar → espera 401 + device revocado en DB) y `logout.test.ts`.

### Validación Fase 3

- [ ] `cd code && npm test -- api/mobile/auth` → todos los tests verdes
- [ ] `cd code && npx tsc --noEmit` → limpio
- [ ] Prueba manual con `curl`:
  ```bash
  # Login con credenciales reales
  curl -s -X POST http://localhost:3000/api/mobile/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"TU_EMAIL","password":"TU_PASSWORD","deviceId":"550e8400-e29b-41d4-a716-446655440000","platform":"android","appVersion":"1.0.0"}' \
    | tee /tmp/login.json | jq
  # → {accessToken, refreshToken, user, device}

  ACCESS=$(jq -r .accessToken /tmp/login.json)
  REFRESH=$(jq -r .refreshToken /tmp/login.json)

  # me con token válido
  curl -s http://localhost:3000/api/mobile/auth/me \
    -H "Authorization: Bearer $ACCESS" | jq
  # → {user: {...}}

  # me sin token → 401
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/mobile/auth/me
  # → 401

  # refresh
  curl -s -X POST http://localhost:3000/api/mobile/auth/refresh \
    -H "Content-Type: application/json" \
    -d "{\"refreshToken\":\"$REFRESH\"}" | jq
  # → nuevo par de tokens

  # intentar reuso del refresh anterior (debe fallar con 401 + device revocado)
  curl -s -X POST http://localhost:3000/api/mobile/auth/refresh \
    -H "Content-Type: application/json" \
    -d "{\"refreshToken\":\"$REFRESH\"}" -w "\nHTTP %{http_code}\n"
  # → HTTP 401 + error "reuse detected"
  ```
- [ ] Decodificar el access token (jwt.io o `node -e "console.log(JSON.parse(Buffer.from('$ACCESS'.split('.')[1], 'base64url').toString()))"`) — debe mostrar `aud: "mobile-access"`, `iss: "dashboard-mobile"`, `exp` ~15 min en el futuro
- [ ] Verificar en DB: `make db-shell` → `SELECT id, platform, last_login_at, revoked_at FROM sync_devices;` — debe mostrar las filas creadas
- [ ] Login web sigue funcionando (regression): `http://localhost:3000/login`

---

## Fase 4 — Endpoints de sincronización (4-6 h)

### Objetivo

Implementar `POST /api/mobile/sync/pull` y `POST /api/mobile/sync/push` — el corazón del sync offline-first.

Las shapes exactas de request/response están en el [Anexo A](#anexo-a--shapes-de-api). Leer esa sección antes de implementar.

### Archivos nuevos

- `code/lib/sync/entities.ts`
- `code/lib/sync/pull-handler.ts`
- `code/lib/sync/push-handler.ts`
- `code/lib/validations/mobile-sync.ts`
- `code/app/api/mobile/sync/pull/route.ts`
- `code/app/api/mobile/sync/push/route.ts`
- `code/__tests__/api/mobile/sync/pull.test.ts`
- `code/__tests__/api/mobile/sync/push.test.ts`

### Paso 4.1 — `code/lib/sync/entities.ts`

Define el registro de entidades sincronizables con su orden de dependencia (crítico para push — parents antes que children — y para pull consistente):

```ts
import { prisma } from "@/lib/db/prisma"
import type { Prisma } from "@prisma/client"

export type SyncEntityName =
  | "workout"
  | "cardio_session"
  | "exercise"
  | "exercise_set"
  | "meal"
  | "food_item"
  | "nutrition_goal"
  | "financial_account"
  | "credit_card"
  | "transaction"
  | "budget"
  | "family_member"
  | "time_log"
  | "event"
  | "reminder"

export interface SyncEntityConfig {
  name: SyncEntityName
  delegate: (userId: string) => {
    findMany: (args: any) => Promise<any[]>
    create: (args: any) => Promise<any>
    update: (args: any) => Promise<any>
    findUnique: (args: any) => Promise<any>
  }
  userScoped: boolean  // tabla tiene userId directo
  parentRef?: {        // tabla anidada; scope via relación
    relationField: string
    parentEntity: SyncEntityName
  }
  /** Orden de dependencia: parents antes que children */
  order: number
}

// Orden crítico: workouts antes que cardio_sessions/exercises; exercises antes que exercise_sets; meals antes que food_items; family_members antes que time_logs/events
export const SYNC_ENTITIES: Record<SyncEntityName, SyncEntityConfig> = {
  workout:            { name: "workout",            delegate: () => prisma.workout,           userScoped: true,  order: 1 },
  cardio_session:     { name: "cardio_session",     delegate: () => prisma.cardioSession,     userScoped: false, parentRef: { relationField: "workout", parentEntity: "workout" }, order: 2 },
  exercise:           { name: "exercise",           delegate: () => prisma.exercise,          userScoped: false, parentRef: { relationField: "workout", parentEntity: "workout" }, order: 2 },
  exercise_set:       { name: "exercise_set",       delegate: () => prisma.exerciseSet,       userScoped: false, parentRef: { relationField: "exercise", parentEntity: "exercise" }, order: 3 },
  meal:               { name: "meal",               delegate: () => prisma.meal,              userScoped: true,  order: 1 },
  food_item:          { name: "food_item",          delegate: () => prisma.foodItem,          userScoped: false, parentRef: { relationField: "meal", parentEntity: "meal" }, order: 2 },
  nutrition_goal:     { name: "nutrition_goal",     delegate: () => prisma.nutritionGoal,     userScoped: true,  order: 1 },
  financial_account:  { name: "financial_account",  delegate: () => prisma.financialAccount,  userScoped: true,  order: 1 },
  credit_card:        { name: "credit_card",        delegate: () => prisma.creditCard,        userScoped: true,  order: 1 },
  transaction:        { name: "transaction",        delegate: () => prisma.transaction,       userScoped: true,  order: 2 },
  budget:             { name: "budget",             delegate: () => prisma.budget,            userScoped: true,  order: 1 },
  family_member:      { name: "family_member",      delegate: () => prisma.familyMember,      userScoped: true,  order: 1 },
  time_log:           { name: "time_log",           delegate: () => prisma.timeLog,           userScoped: true,  order: 2 },
  event:              { name: "event",              delegate: () => prisma.event,             userScoped: true,  order: 2 },
  reminder:           { name: "reminder",           delegate: () => prisma.reminder,          userScoped: true,  order: 1 },
}

export const SYNC_ENTITY_ORDER: SyncEntityName[] = (
  Object.values(SYNC_ENTITIES)
    .sort((a, b) => a.order - b.order)
    .map((e) => e.name)
)
```

**NOTA**: revisar el `schema.prisma` y ajustar `delegate` según los nombres reales de las tablas (puede ser `prisma.workout` o `prisma.workouts` dependiendo del `@@map`). Si `Transaction` no se llama directamente `transaction` en el cliente, adaptar.

### Paso 4.2 — `code/lib/validations/mobile-sync.ts`

```ts
import { z } from "zod"

export const SyncCursor = z.object({
  updatedAt: z.number().int(),
  id: z.string(),
})

export const SyncPullRequest = z.object({
  deviceId: z.string().uuid(),
  since: z.number().int().min(0).default(0),
  entities: z.array(z.string()).min(1),
  cursors: z.record(z.string(), SyncCursor).optional().default({}),
  pageSize: z.number().int().min(1).max(1000).default(500),
})
export type SyncPullRequest = z.infer<typeof SyncPullRequest>

export const SyncPushOperation = z.object({
  opId: z.string().uuid(),
  entity: z.string(),
  op: z.enum(["upsert", "delete"]),
  localId: z.string(),
  serverId: z.string().nullable().optional(),
  parentRef: z.object({ entity: z.string(), opId: z.string().uuid() }).optional(),
  clientUpdatedAt: z.number().int(),
  data: z.record(z.string(), z.any()).optional(),
})
export type SyncPushOperation = z.infer<typeof SyncPushOperation>

export const SyncPushRequest = z.object({
  deviceId: z.string().uuid(),
  clientTime: z.number().int(),
  operations: z.array(SyncPushOperation).min(1).max(500),
})
export type SyncPushRequest = z.infer<typeof SyncPushRequest>
```

### Paso 4.3 — `code/lib/sync/pull-handler.ts`

Pseudocódigo (rellenar según helpers Prisma reales):

```ts
import { prisma } from "@/lib/db/prisma"
import { SYNC_ENTITIES, type SyncEntityName } from "./entities"
import type { SyncPullRequest } from "@/lib/validations/mobile-sync"

export interface PullBucket {
  upserts: unknown[]
  deletes: string[]
  nextCursor: { updatedAt: number; id: string } | null
  hasMore: boolean
}

export interface PullResult {
  serverTime: number
  entities: Record<string, PullBucket>
}

export async function handlePull(
  userId: string,
  req: SyncPullRequest
): Promise<PullResult> {
  const serverTime = Date.now()
  const result: PullResult = { serverTime, entities: {} }

  for (const entityName of req.entities) {
    const config = SYNC_ENTITIES[entityName as SyncEntityName]
    if (!config) continue

    const cursor = req.cursors[entityName]
    const since = cursor?.updatedAt ?? req.since

    // Construir filtro where según si es user-scoped o anidado
    const where: Record<string, unknown> = config.userScoped
      ? { userId }
      : buildNestedWhere(config, userId)

    // Filtro por delta: updatedAt > since OR deletedAt > since
    where.OR = [
      { updatedAt: { gt: new Date(since) } },
      { deletedAt: { gt: new Date(since) } },
    ]

    const delegate = config.delegate(userId)
    const rows = await delegate.findMany({
      where,
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: req.pageSize + 1,
      // En la implementación real, incluir todos los campos relevantes.
      // SOLO excluir campos internos que no deberían bajar al cliente.
    })

    const hasMore = rows.length > req.pageSize
    const page = hasMore ? rows.slice(0, req.pageSize) : rows

    const upserts: unknown[] = []
    const deletes: string[] = []
    for (const row of page) {
      if ((row as any).deletedAt) {
        deletes.push((row as any).id)
      } else {
        upserts.push(row)
      }
    }

    const last = page[page.length - 1] as { updatedAt: Date; id: string } | undefined
    const nextCursor = last
      ? { updatedAt: last.updatedAt.getTime(), id: last.id }
      : null

    result.entities[entityName] = { upserts, deletes, nextCursor, hasMore }
  }

  // Update SyncDevice.lastSyncAt
  await prisma.syncDevice.update({
    where: { id: req.deviceId },
    data: { lastSyncAt: new Date(serverTime) },
  })

  return result
}

function buildNestedWhere(config: any, userId: string): Record<string, unknown> {
  // Ejemplo: exercise scope via workout.userId
  // exercise_set scope via exercise.workout.userId
  if (config.parentRef.parentEntity === "workout") {
    return { workout: { userId } }
  }
  if (config.parentRef.parentEntity === "meal") {
    return { meal: { userId } }
  }
  if (config.parentRef.parentEntity === "exercise") {
    return { exercise: { workout: { userId } } }
  }
  throw new Error(`Unsupported nested scope: ${config.parentRef.parentEntity}`)
}
```

### Paso 4.4 — `code/lib/sync/push-handler.ts`

```ts
import { prisma } from "@/lib/db/prisma"
import { SYNC_ENTITIES, SYNC_ENTITY_ORDER, type SyncEntityName } from "./entities"
import type { SyncPushRequest, SyncPushOperation } from "@/lib/validations/mobile-sync"

export interface PushOpResult {
  opId: string
  status: "applied" | "conflict" | "rejected"
  serverId?: string
  serverUpdatedAt?: number
  reason?: string
  serverVersion?: unknown
}

export interface PushResult {
  serverTime: number
  results: PushOpResult[]
}

export async function handlePush(
  userId: string,
  deviceId: string,
  req: SyncPushRequest
): Promise<PushResult> {
  const serverTime = Date.now()
  const results: PushOpResult[] = []
  const idMap = new Map<string, string>()  // opId → serverId (para parentRef)

  // Ordenar operations por dependencia (workouts antes que exercises)
  const ordered = [...req.operations].sort((a, b) => {
    const oa = SYNC_ENTITIES[a.entity as SyncEntityName]?.order ?? 99
    const ob = SYNC_ENTITIES[b.entity as SyncEntityName]?.order ?? 99
    return oa - ob
  })

  for (const op of ordered) {
    // Idempotencia: si el opId ya está en SyncOperationLog, devolver el resultado cacheado
    const logged = await prisma.syncOperationLog.findUnique({
      where: { opId: op.opId },
      select: { serverId: true },
    })
    if (logged) {
      results.push({
        opId: op.opId,
        status: "applied",
        serverId: logged.serverId ?? undefined,
      })
      if (logged.serverId) idMap.set(op.opId, logged.serverId)
      continue
    }

    try {
      const result = await applyOperation(userId, op, idMap)
      results.push(result)
      if (result.status === "applied") {
        await prisma.syncOperationLog.create({
          data: {
            opId: op.opId,
            deviceId,
            serverId: result.serverId ?? null,
          },
        })
        if (result.serverId) idMap.set(op.opId, result.serverId)
      }
    } catch (err) {
      results.push({
        opId: op.opId,
        status: "rejected",
        reason: err instanceof Error ? err.message : "unknown",
      })
    }
  }

  await prisma.syncDevice.update({
    where: { id: deviceId },
    data: { lastPushedAt: new Date(serverTime) },
  })

  return { serverTime, results }
}

async function applyOperation(
  userId: string,
  op: SyncPushOperation,
  idMap: Map<string, string>
): Promise<PushOpResult> {
  const config = SYNC_ENTITIES[op.entity as SyncEntityName]
  if (!config) {
    return { opId: op.opId, status: "rejected", reason: "unknown_entity" }
  }

  // TODO: validar op.data con el Zod schema correspondiente de /lib/validations/
  // (workouts.ts, meals.ts, etc.). Si falla, retornar rejected.

  // Resolver parentRef: localId→serverId en el mismo batch
  const data = resolveParentRefs(op, idMap)

  const delegate = config.delegate(userId) as any

  if (op.op === "delete") {
    if (!op.serverId) return { opId: op.opId, status: "rejected", reason: "missing_server_id" }
    const existing = await delegate.findUnique({ where: { id: op.serverId } })
    if (!existing) return { opId: op.opId, status: "applied" }  // ya borrado, idempotente
    if (existing.updatedAt.getTime() > op.clientUpdatedAt) {
      return {
        opId: op.opId,
        status: "conflict",
        reason: "server_newer",
        serverVersion: existing,
      }
    }
    const updated = await delegate.update({
      where: { id: op.serverId },
      data: { deletedAt: new Date() },
    })
    return {
      opId: op.opId,
      status: "applied",
      serverId: updated.id,
      serverUpdatedAt: updated.updatedAt.getTime(),
    }
  }

  // op.op === "upsert"
  if (op.serverId) {
    const existing = await delegate.findUnique({ where: { id: op.serverId } })
    if (existing?.deletedAt) {
      return {
        opId: op.opId,
        status: "conflict",
        reason: "deleted_on_server",
        serverVersion: existing,
      }
    }
    if (existing && existing.updatedAt.getTime() > op.clientUpdatedAt) {
      return {
        opId: op.opId,
        status: "conflict",
        reason: "server_newer",
        serverVersion: existing,
      }
    }
    if (existing) {
      const updated = await delegate.update({
        where: { id: op.serverId },
        data: { ...sanitizeData(data, userId), updatedAt: new Date() },
      })
      return {
        opId: op.opId,
        status: "applied",
        serverId: updated.id,
        serverUpdatedAt: updated.updatedAt.getTime(),
      }
    }
  }

  // Crear nuevo (serverId null o no existe)
  const created = await delegate.create({
    data: {
      ...sanitizeData(data, userId),
      ...(config.userScoped ? { userId } : {}),
    },
  })
  return {
    opId: op.opId,
    status: "applied",
    serverId: created.id,
    serverUpdatedAt: created.updatedAt.getTime(),
  }
}

function resolveParentRefs(op: SyncPushOperation, idMap: Map<string, string>) {
  // TODO: según la entidad, mapear op.data.workoutId (local) a serverId via idMap si aplica
  return op.data ?? {}
}

function sanitizeData(data: Record<string, unknown>, userId: string) {
  // FORZAR userId en cada escritura — nunca confiar en el payload del cliente
  const clean = { ...data }
  delete (clean as any).userId
  delete (clean as any).id
  delete (clean as any).createdAt
  delete (clean as any).updatedAt
  return clean
}
```

### Paso 4.5 — Route handlers

`code/app/api/mobile/sync/pull/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { handlePull } from "@/lib/sync/pull-handler"
import { SyncPullRequest } from "@/lib/validations/mobile-sync"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    const body = await req.json().catch(() => null)
    const parsed = SyncPullRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    if (parsed.data.deviceId !== deviceId) {
      return NextResponse.json({ error: "Device mismatch" }, { status: 403 })
    }
    const result = await handlePull(userId, parsed.data)
    return NextResponse.json(result)
  })
}
```

`code/app/api/mobile/sync/push/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { handlePush } from "@/lib/sync/push-handler"
import { SyncPushRequest } from "@/lib/validations/mobile-sync"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    const body = await req.json().catch(() => null)
    const parsed = SyncPushRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    if (parsed.data.deviceId !== deviceId) {
      return NextResponse.json({ error: "Device mismatch" }, { status: 403 })
    }
    const result = await handlePush(userId, deviceId, parsed.data)
    return NextResponse.json(result)
  })
}
```

### Paso 4.6 — Tests

Estructurar tests en 3 bloques por cada endpoint:

**`pull.test.ts`**:
- Pull inicial (`since=0`) devuelve todos los datos del usuario
- Pull con cursor paginea correctamente (crear 501 workouts y verificar `hasMore=true`)
- Soft-deletes aparecen en `deletes[]`
- Scope de userId: crear user B, insertar datos de B, pull como user A → no devuelve nada de B
- `deviceId` del request debe coincidir con el del token (403 si no)

**`push.test.ts`**:
- Upsert nuevo (serverId=null) crea fila y devuelve serverId
- Upsert con serverId existente y `clientUpdatedAt > server.updatedAt` → actualiza
- Upsert con serverId existente y `clientUpdatedAt < server.updatedAt` → `conflict: server_newer`
- Upsert contra fila con `deletedAt != null` → `conflict: deleted_on_server`
- Delete aplica soft delete
- Idempotencia: reenviar el mismo opId → devuelve mismo serverId, no duplica
- `parentRef`: crear workout + exercise en mismo batch, exercise.data.workoutId=<opId-workout> → al aplicar, workoutId se resuelve al serverId recién creado
- `userId` del payload se ignora (siempre se usa el del token)

### Validación Fase 4

- [ ] `cd code && npm test -- api/mobile/sync` → todos verdes
- [ ] `cd code && npx tsc --noEmit` → limpio
- [ ] Smoke E2E manual con curl:
  ```bash
  # Usar ACCESS token de Fase 3
  DEVICE="550e8400-e29b-41d4-a716-446655440000"

  # Pull inicial
  curl -s -X POST http://localhost:3000/api/mobile/sync/pull \
    -H "Authorization: Bearer $ACCESS" \
    -H "Content-Type: application/json" \
    -d "{\"deviceId\":\"$DEVICE\",\"since\":0,\"entities\":[\"workout\",\"meal\",\"transaction\"],\"pageSize\":500}" \
    | jq '.entities | to_entries | map({entity: .key, upserts: (.value.upserts|length), deletes: (.value.deletes|length)})'
  # → debe listar workout/meal/transaction con counts

  # Push un workout nuevo
  OPID=$(uuidgen)
  curl -s -X POST http://localhost:3000/api/mobile/sync/push \
    -H "Authorization: Bearer $ACCESS" \
    -H "Content-Type: application/json" \
    -d "{
      \"deviceId\":\"$DEVICE\",
      \"clientTime\":$(date +%s000),
      \"operations\":[{
        \"opId\":\"$OPID\",
        \"entity\":\"workout\",
        \"op\":\"upsert\",
        \"localId\":\"local-1\",
        \"clientUpdatedAt\":$(date +%s000),
        \"data\":{\"name\":\"Test mobile\",\"type\":\"GYM\",\"date\":\"2026-04-20T10:00:00Z\",\"duration\":30}
      }]
    }" | jq
  # → results[0].status = "applied", serverId presente

  # Re-push del mismo opId (idempotencia)
  curl -s -X POST http://localhost:3000/api/mobile/sync/push \
    -H "Authorization: Bearer $ACCESS" \
    -H "Content-Type: application/json" \
    -d "{\"deviceId\":\"$DEVICE\",\"clientTime\":$(date +%s000),\"operations\":[{\"opId\":\"$OPID\",\"entity\":\"workout\",\"op\":\"upsert\",\"localId\":\"local-1\",\"clientUpdatedAt\":$(date +%s000),\"data\":{\"name\":\"Test mobile\",\"type\":\"GYM\",\"date\":\"2026-04-20T10:00:00Z\"}}]}" | jq
  # → mismo serverId, sin duplicado

  # Verificar en DB
  make db-shell
  # SELECT id, name FROM workouts WHERE name='Test mobile';
  # → una sola fila
  ```
- [ ] Crear un segundo usuario de test y confirmar que pull como user A no trae datos de user B (scope multi-tenant intacto)
- [ ] Login web sigue funcionando

---

## Fase 5 — Catálogo + CORS + env (1-2 h)

### Objetivo

1. Endpoint `GET /api/mobile/catalog` con soporte ETag/If-None-Match para que el catálogo (poco cambiante) se cachee agresivamente en el cliente.
2. CORS headers en `/api/mobile/:path*`.
3. Documentar env vars nuevas.

### Paso 5.1 — `code/app/api/mobile/catalog/route.ts`

```ts
import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    // Compute ETag desde max(updatedAt) del conjunto relevante
    const maxUpdated = await prisma.catalogItem.aggregate({
      where: { OR: [{ userId: null, isSystem: true }, { userId }] },
      _max: { updatedAt: true },
    })
    const basis = maxUpdated._max.updatedAt?.getTime().toString() ?? "0"
    const etag = `"${createHash("sha1").update(basis).digest("hex")}"`

    const ifNoneMatch = req.headers.get("if-none-match")
    if (ifNoneMatch === etag) {
      return new NextResponse(null, { status: 304, headers: { ETag: etag } })
    }

    const items = await prisma.catalogItem.findMany({
      where: { OR: [{ userId: null, isSystem: true }, { userId }] },
      orderBy: [{ catalogType: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    })

    return NextResponse.json(
      { etag, items },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}
```

### Paso 5.2 — CORS en `code/next.config.ts`

Añadir (o extender si ya hay `headers()`):

```ts
async headers() {
  return [
    {
      source: "/api/mobile/:path*",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
        { key: "Access-Control-Allow-Headers", value: "Authorization, Content-Type, If-None-Match" },
        { key: "Access-Control-Max-Age", value: "86400" },
      ],
    },
  ]
},
```

**Nota**: apps nativas Android/iOS no envían un `Origin` significativo, así que `*` es seguro. La seguridad la provee el JWT. Si en el futuro se agrega un wrapper web (PWA/Capacitor), restringir a dominios específicos.

### Paso 5.3 — Documentar env vars

Crear `docs/mobile/ENV.md`:

```md
# Variables de entorno — Mobile

## Nueva variable

- `MOBILE_JWT_SALT`: string aleatorio de 64 caracteres (hex).
  Se concatena con `NEXTAUTH_SECRET` para derivar el secret de firma JWT
  móvil. Asegura que un token mobile NUNCA se acepta como sesión web y
  viceversa.

### Generación

```bash
openssl rand -hex 32
```

### Ubicación

- `code/.env.local` (desarrollo local)
- `code/.env.production` (producción — añadir manualmente, NO commitear)

### Rotación

Si se rota, todas las apps móviles serán forzadas a re-login. Planear
rotación coordinada con release de app que maneje 401 graceful.
```

Actualizar `code/.env.production.template` (si existe) añadiendo:
```
MOBILE_JWT_SALT=""  # Generar con: openssl rand -hex 32
```

### Validación Fase 5

- [ ] `curl` con login válido y luego `GET /api/mobile/catalog`:
  ```bash
  RESP=$(curl -s -i http://localhost:3000/api/mobile/catalog -H "Authorization: Bearer $ACCESS")
  echo "$RESP" | head -20
  # → status 200, header ETag: "..."

  ETAG=$(echo "$RESP" | grep -i ^etag | awk '{print $2}' | tr -d '\r')
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/mobile/catalog \
    -H "Authorization: Bearer $ACCESS" \
    -H "If-None-Match: $ETAG"
  # → 304
  ```
- [ ] `curl -X OPTIONS` devuelve CORS headers:
  ```bash
  curl -s -i -X OPTIONS http://localhost:3000/api/mobile/sync/pull \
    -H "Origin: https://dashboard.malacaran8n.uk" \
    -H "Access-Control-Request-Method: POST" | head -10
  # → access-control-allow-origin, allow-methods, allow-headers presentes
  ```
- [ ] `docs/mobile/ENV.md` existe y documenta MOBILE_JWT_SALT
- [ ] `code/.env.local` tiene MOBILE_JWT_SALT definido

---

## Fase 6 — Regresión, docs y despliegue (1-2 h)

### Objetivo

Garantizar que la web no se rompió, documentar la API, y desplegar seguro a producción.

### Paso 6.1 — Smoke test completo (dev)

```bash
cd /home/badfaceserverlap/personal-dashboard/code

# Build completo
npm run build
# → sin errores

# Lint
npm run lint
# → limpio

# TypeCheck
npx tsc --noEmit
# → limpio

# Suite de tests completa
npm test
# → todos verdes, cobertura módulos mobile > 80%
```

### Paso 6.2 — Smoke flujo web (manual)

Iniciar `npm run dev` y verificar en navegador:

- [ ] `http://localhost:3000/login` — login con credenciales existentes → redirige a dashboard
- [ ] Crear un workout desde la web → aparece en la lista
- [ ] Crear una transacción → aparece
- [ ] Registrar un nuevo usuario → email de verificación llega (si RESEND_API_KEY configurado)
- [ ] Logout web → redirige a `/login`, cookie borrada

### Paso 6.3 — Documentación adicional

Crear `docs/mobile/API_CONTRACT.md` con las shapes del [Anexo A](#anexo-a--shapes-de-api) y ejemplos curl de cada endpoint. Debe ser el referente para el equipo Android.

Crear `docs/mobile/BACKEND_OVERVIEW.md`:

```md
# Backend Mobile — Resumen arquitectónico

## Qué se añadió

- 4 endpoints de auth bajo `/api/mobile/auth/*` (login, refresh, logout, me)
- 2 endpoints de sync bajo `/api/mobile/sync/*` (pull, push)
- 1 endpoint de catálogo con ETag
- Tabla `sync_devices` (rastrea instalaciones de app)
- Tabla `sync_operation_log` (idempotencia push)
- Columna `deletedAt` en 16 tablas MVP (soft delete para tombstones)
- Índices `(userId, updatedAt)` en las mismas 16 tablas

## Qué NO se tocó

- NextAuth web (sigue con cookies, session JWT 30 días)
- Schemas de negocio existentes (solo se añadieron columnas)
- 47 API routes web
- Fiscal y Onchain (no van a la app móvil — siguen siendo web-only)

## Variables de entorno

Ver `ENV.md`.

## Tests

`code/__tests__/api/mobile/` — cobertura completa de auth + sync.

## Secuencia de sync típica

1. Cliente loguea → obtiene (access, refresh) + user.id + device.id
2. Pull inicial `since=0` → todos los datos del usuario
3. Operar offline — escribe local + encola en sync_queue local
4. Push batch → aplica, devuelve mapping local→server
5. Pull delta `since=lastSync` → trae cambios de otros dispositivos
6. Access token expira 15 min → usa refresh → rota el par

## Conflict resolution

Last-write-wins por `updatedAt` (tie → gana servidor). Si el servidor
detecta una versión más nueva al push, responde `status: "conflict"` con
`serverVersion` para que el cliente la aplique en su DB local y re-encole
el cambio usando esos datos como base.
```

Actualizar `code/README.md` (si existe, sino el root) con sección "Mobile support" apuntando a estos docs.

### Paso 6.4 — Deploy a producción

**IMPORTANTE**: backup antes de deploy.

```bash
cd /home/badfaceserverlap/personal-dashboard

# 1. Backup explícito
make backup
ls -la backups/ | tail -3
# → verificar archivo nuevo con fecha de hoy

# 2. Añadir MOBILE_JWT_SALT a .env.production
#    (generar con: openssl rand -hex 32)
#    El agente NO edita .env.production. El USUARIO debe pegarlo.
#    Listar comando al usuario:
echo "openssl rand -hex 32"
#    → pedir al usuario que añada MOBILE_JWT_SALT="..." en code/.env.production

# 3. Migración producción
#    Prisma migrate deploy es NON-DESTRUCTIVE por diseño (solo aplica pendientes)
#    Pero queremos tener control manual:
cd code
npx prisma migrate status
# → debe mostrar la nueva como pendiente en producción (no aplicada)

# 4. Aplicar
npx prisma migrate deploy
# → aplica sync_devices, sync_operation_log, deletedAt + índices

# 5. Rebuild y despliegue
cd ..
make prod-build
# → rebuild de la imagen Docker con los nuevos endpoints

# 6. Health check post-deploy
curl -s https://dashboard.malacaran8n.uk/api/health | jq
# → {status: "healthy", ...}

curl -s -X POST https://dashboard.malacaran8n.uk/api/mobile/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"TU_EMAIL","password":"TU_PASSWORD","deviceId":"550e8400-e29b-41d4-a716-446655440099","platform":"android","appVersion":"1.0.0"}' \
  | jq
# → tokens + user — funciona contra producción real
```

### Paso 6.5 — Commit y PR

```bash
cd /home/badfaceserverlap/personal-dashboard

# Stage SOLO archivos específicos (regla CLAUDE.md: nunca git add .)
git add code/prisma/schema.prisma
git add code/prisma/migrations/
git add code/lib/auth/mobile-jwt.ts
git add code/lib/auth/mobile-middleware.ts
git add code/lib/auth/errors.ts
git add code/lib/validations/mobile-auth.ts
git add code/lib/validations/mobile-sync.ts
git add code/lib/sync/entities.ts
git add code/lib/sync/pull-handler.ts
git add code/lib/sync/push-handler.ts
git add code/app/api/mobile/
git add code/next.config.ts
git add code/__tests__/lib/auth/mobile-jwt.test.ts
git add code/__tests__/api/mobile/
git add docs/mobile/

# Si añadiste jose a package.json:
git add code/package.json code/package-lock.json

# Commit
git commit -m "$(cat <<'EOF'
feat(mobile): add JWT auth and sync endpoints for KMM app

- New /api/mobile/* endpoints: auth (login/refresh/logout/me), sync (pull/push), catalog (ETag)
- Separate JWT with audience "mobile-access"/"mobile-refresh" (isolated from NextAuth web)
- New tables: sync_devices, sync_operation_log
- Soft delete (deletedAt) + (userId, updatedAt) indexes on 16 MVP tables for delta sync
- Refresh token rotation with reuse detection
- CORS enabled only for /api/mobile/*
- Web auth (NextAuth cookies) untouched

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>
EOF
)"

# PR
git push -u origin feature/mobile-backend-sync
gh pr create --base main --title "feat: Mobile backend support (JWT auth + sync endpoints)" --body "$(cat <<'EOF'
## Summary

- Añade capa `/api/mobile/*` para la app Android KMM (ver `docs/mobile/ANDROID_IMPLEMENTATION.md`)
- JWT móvil separado de NextAuth (audience distinta, salt propio)
- Sync offline-first: pull con cursor + push con LWW + idempotencia
- Web auth (cookies) intacta

## Test plan

- [x] Unit tests auth + sync (ver `code/__tests__/api/mobile/`)
- [x] curl smoke tests en dev
- [x] Regresión web: login, crear workout/transaction/meal, logout
- [x] Migración Prisma aplicada sin downtime (DB personal pequeña)
- [ ] Invitar tester al APK Android cuando esté listo (ANDROID_IMPLEMENTATION.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

### Validación Fase 6 — GO / NO-GO para Android

- [ ] `npm run build` verde
- [ ] `npm test` suite completa verde
- [ ] Smoke E2E dev: login → pull → push → logout funciona
- [ ] Backup de DB productivo hecho
- [ ] `npx prisma migrate deploy` en producción exitoso
- [ ] `GET /api/health` en producción → 200
- [ ] Login web real en `https://dashboard.malacaran8n.uk/login` funciona
- [ ] `curl POST /api/mobile/auth/login` contra producción funciona con credenciales reales
- [ ] PR abierta y mergeada (o en review)

**Si todos ✅ → el agente de Android puede empezar siguiendo `ANDROID_IMPLEMENTATION.md`.**

---

## Rollback plan

Si algo se rompe tras deploy a producción:

```bash
# 1. Revert del commit de migración
cd /home/badfaceserverlap/personal-dashboard
git log --oneline -5
# copiar el hash del commit "feat(mobile): ..."
git revert <hash>
git push origin main

# 2. Marcar migración como rolled back en Prisma
cd code
npx prisma migrate resolve --rolled-back <nombre_migration>

# 3. Rebuild
cd ..
make prod-build

# 4. Si la migración ya corrió datos: restaurar backup
# Listar backups
ls -la backups/
# Restaurar (comando destructivo, confirmar antes)
# make db-restore BACKUP=backups/backup_YYYYMMDD_HHMMSS.sql
```

**Nota**: todas las adiciones de Fase 1 son aditivas (columnas nullable, tablas nuevas, índices). En teoría no es necesario revertir el schema — la web no las usa. El rollback típico es solo revertir el commit de código.

---

## Anexo A — Shapes de API

### Login

`POST /api/mobile/auth/login`

**Request**:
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

**Response 200**:
```json
{
  "accessToken": "eyJhbG...",
  "refreshToken": "eyJhbG...",
  "accessTokenExpiresAt": 1729459200000,
  "refreshTokenExpiresAt": 1734729600000,
  "user": {
    "id": "clabcd...",
    "email": "user@example.com",
    "name": "Luis",
    "role": "USER"
  },
  "device": { "id": "550e8400-...", "registeredAt": 1729459100000 }
}
```

**Errores**: 400 (validación), 401 (credenciales malas), 403 (email no verificado en prod)

### Refresh

`POST /api/mobile/auth/refresh`

**Request**: `{ "refreshToken": "eyJhbG..." }`

**Response 200**: mismo shape que login pero sin `user` ni `device`.

**Errores**: 400, 401 (inválido, expirado, revocado, reuso detectado)

### Logout

`POST /api/mobile/auth/logout`

**Headers**: `Authorization: Bearer <accessToken>`

**Response 200**: `{ "success": true }`

### Me

`GET /api/mobile/auth/me`

**Headers**: `Authorization: Bearer <accessToken>`

**Response 200**: `{ "user": { "id", "email", "name", "role", "image" } }`

### Sync Pull

`POST /api/mobile/sync/pull`

**Headers**: `Authorization: Bearer <accessToken>`

**Request**:
```json
{
  "deviceId": "550e8400-...",
  "since": 1729400000000,
  "entities": ["workout","exercise","exercise_set","meal","food_item","transaction","financial_account","credit_card","family_member","time_log","event","budget","nutrition_goal","reminder","cardio_session"],
  "cursors": { "workout": { "updatedAt": 1729400000000, "id": "cuid1" } },
  "pageSize": 500
}
```

**Response 200**:
```json
{
  "serverTime": 1729459200000,
  "entities": {
    "workout": {
      "upserts": [{ "id": "cuid1", "userId": "...", "name": "Push Day", "type": "GYM", "date": "2026-04-20T10:00:00Z", "duration": 60, "updatedAt": "2026-04-20T10:30:00Z" }],
      "deletes": ["cuid9","cuid10"],
      "nextCursor": { "updatedAt": 1729459000000, "id": "cuid500" },
      "hasMore": true
    },
    "exercise": { "upserts": [], "deletes": [], "nextCursor": null, "hasMore": false }
  }
}
```

### Sync Push

`POST /api/mobile/sync/push`

**Headers**: `Authorization: Bearer <accessToken>`

**Request**:
```json
{
  "deviceId": "550e8400-...",
  "clientTime": 1729459200000,
  "operations": [
    {
      "opId": "b4f7d...",
      "entity": "workout",
      "op": "upsert",
      "localId": "local-cuid-1",
      "serverId": null,
      "clientUpdatedAt": 1729459100000,
      "data": { "name": "Leg Day", "type": "GYM", "date": "2026-04-20T10:00:00Z", "duration": 45 }
    },
    {
      "opId": "c5a8e...",
      "entity": "exercise",
      "op": "upsert",
      "localId": "local-cuid-2",
      "serverId": null,
      "parentRef": { "entity": "workout", "opId": "b4f7d..." },
      "clientUpdatedAt": 1729459100000,
      "data": { "sets": 4, "reps": 10, "weight": 80 }
    }
  ]
}
```

**Response 200**:
```json
{
  "serverTime": 1729459300000,
  "results": [
    { "opId": "b4f7d...", "status": "applied", "serverId": "srv-cuid-new", "serverUpdatedAt": 1729459300000 },
    { "opId": "c5a8e...", "status": "applied", "serverId": "srv-cuid-2", "serverUpdatedAt": 1729459300000 }
  ]
}
```

**Estados de resultado**:
- `"applied"`: la operación fue aplicada. `serverId` presente.
- `"conflict"`: servidor tiene una versión más nueva. `reason`: `server_newer` | `deleted_on_server`. `serverVersion` con la fila actual. Cliente debe hacer `upsertFromServer` y decidir si re-push.
- `"rejected"`: validación falló o entidad desconocida. `reason` indica por qué.

### Catalog

`GET /api/mobile/catalog`

**Headers**: `Authorization: Bearer <accessToken>`, `If-None-Match: "<etag>"` (opcional)

**Response 200**:
```json
{
  "etag": "\"abc123...\"",
  "items": [
    { "id": "...", "catalogType": "transaction_category", "name": "Alimentación", "slug": "food", "parentId": null, "level": 0, "icon": "🍽️", "color": "#4caf50", "sortOrder": 0, "isSystem": true, "userId": null }
  ]
}
```

**Response 304** (si `If-None-Match` coincide): sin body.
