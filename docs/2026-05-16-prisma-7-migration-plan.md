# Plan de migración Prisma 6 → 7

**Fecha:** 2026-05-16
**Estado:** propuesta — **no ejecutado**. Prerrequisito: estar ya en Prisma 6
(ver `docs/2026-05-16-prisma-6-upgrade.md`).

> Prisma 7 no es un bump más: reorganiza cómo se genera, configura e instancia
> el cliente. Este documento desglosa el trabajo en fases independientes y
> verificables. Estimación total: **media jornada** de trabajo enfocado +
> pruebas, en una feature branch dedicada.

---

## 1. Por qué 6 → 7 es un proyecto aparte

Prisma 7 introduce, todos a la vez:

1. **ESM obligatorio** en el proyecto (`"type": "module"`).
2. **Generador nuevo** `prisma-client` (TypeScript, sin engine de Rust) en lugar
   de `prisma-client-js`, con ruta `output` **obligatoria**.
3. **Driver adapters obligatorios** — ya no se pasa la connection string al
   `PrismaClient`; se instancia un adapter (`PrismaPg`).
4. **`prisma.config.ts`** como configuración central; la `url` sale del
   `datasource`.
5. El `.env` **ya no se autocarga**.

Cada uno toca un archivo crítico distinto. Hacerlos en fases permite verificar
y revertir por partes.

## 2. Estado de partida (auditado el 2026-05-16)

| Punto | Estado | ¿Listo para v7? |
|-------|--------|-----------------|
| Node.js | 20.20.2 | ✅ (req. ≥ 20.19) |
| TypeScript | 5.9.3 | ✅ (req. ≥ 5.4) |
| `tsconfig` `module` / `moduleResolution` | `esnext` / `bundler` | ✅ |
| `tsconfig` `target` | `ES2017` | ⚠️ subir a `ES2023` |
| `package.json` `type` | ausente (CommonJS) | ⚠️ poner `"module"` |
| Imports directos de `@prisma/client` | **35 archivos** | ⚠️ reescribir a la ruta `output` |
| Singleton `lib/db/prisma.ts` | `new PrismaClient({log})` | ⚠️ pasar `adapter` |
| Enums con valores `@map` | ninguno | ✅ (sin riesgo del cambio de nombres de enum) |
| Client middleware `$use` / `$extends` | no se usa | ✅ |
| Seeds | `ts-node` con `module: CommonJS` | ⚠️ incompatibles con ESM — migrar a `tsx` |
| Docker | `binaryTargets`, copia `node_modules/.prisma` | ⚠️ rehacer (v7 no tiene engine binario) |
| `@auth/prisma-adapter` | `^2.11.1` | ❓ verificar compat con cliente v7 |

## 3. Plan por fases

Todo en una branch `chore/prisma-7-upgrade`. Tras cada fase: `tsc` + `lint` +
`build` verdes antes de seguir.

### Fase 0 — Prerrequisitos y spike de compatibilidad

- Confirmar que `@auth/prisma-adapter` funciona con un `PrismaClient` v7
  (instanciado con adapter). Si no, buscar versión compatible o adaptar.
- Instalar dependencias: `npm i @prisma/adapter-pg pg` + `npm i -D @types/pg tsx`.
- Crear la branch desde `main`.

**Criterio de salida:** se sabe si NextAuth bloquea o no.

### Fase 1 — Conversión a ESM

- `package.json`: agregar `"type": "module"`.
- `tsconfig.json`: `target` → `ES2023` (el resto ya está bien).
- Renombrar/ajustar configs que asuman CommonJS: `next.config`, `postcss.config`,
  `tailwind.config`, `eslint` — verificar que cargan como ESM (Next.js 16 lo
  soporta; suele bastar con que sean `.mjs` o `.ts`).
- Seeds: reemplazar `ts-node` por `tsx` en el script `prisma:seed` y revisar
  imports relativos (ESM exige extensión explícita en algunos casos).

**Riesgo:** es el cambio más transversal. Verificar `npm run dev`,
`npm run build` y `npm run prisma:seed`.

### Fase 2 — Generador `prisma-client` + `output`

- En `schema.prisma`, reemplazar el bloque `generator client`:
  ```prisma
  generator client {
    provider = "prisma-client"
    output   = "../lib/generated/prisma"
  }
  ```
- Eliminar `binaryTargets` (v7 no usa engine de Rust → no hay binarios).
- Añadir `lib/generated/` al `.gitignore` (se regenera) **o** versionarlo;
  recomendado: gitignore + `prisma generate` en `postinstall` y en Docker.

### Fase 3 — Reescritura de imports (35 archivos)

- Cambiar `from "@prisma/client"` → `from "@/lib/generated/prisma/client"`
  (o el alias que se defina) en los **35 archivos** que importan tipos/enums
  (`WorkoutType`, `NotificationKind`, `Prisma`, `AchievementCategory`, …).
- El singleton `lib/db/prisma.ts` también cambia su import de `PrismaClient`.
- Mecánico pero amplio: hacerlo con un codemod / `sed` y luego revisar.

### Fase 4 — Driver adapter en el singleton

- Reescribir `lib/db/prisma.ts`:
  ```ts
  import { PrismaClient } from "@/lib/generated/prisma/client"
  import { PrismaPg } from "@prisma/adapter-pg"

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
  export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter, log: [...] })
  ```
- ⚠️ **Pool de conexiones:** los defaults del adapter (`pg`) difieren de los del
  engine v6. Si aparecen timeouts, configurar `max`, `idleTimeoutMillis`, etc.
  en el `PrismaPg`.

### Fase 5 — `prisma.config.ts` + carga de `.env`

- Crear `code/prisma.config.ts` con: ubicación del schema, migraciones, seed y
  la `url` de la base (sale del `datasource`).
- El `.env` ya no se autocarga: cargar `dotenv` explícitamente donde se invoque
  el CLI (scripts npm, entrypoint de Docker).
- Revisar scripts: `--skip-generate` / `--skip-seed` / `--schema` ya no existen.

### Fase 6 — Docker

- `Dockerfile`: ya no se copian binarios de engine (`node_modules/.prisma`,
  parte de `@prisma`). El cliente generado vive en `lib/generated/prisma` y se
  copia con el resto del código / se regenera en build.
- Ajustar el `prisma generate` de las etapas `deps` y `builder`.
- CLI global: ya está en `prisma@6.19.3` → subir a la v7 correspondiente.
- `docker-entrypoint.sh`: el `migrate deploy` necesita el `.env` cargado.

### Fase 7 — Verificación end-to-end

- `tsc` + `lint` + `build` verdes.
- `npm run prisma:seed` funciona.
- Smoke test: login mobile, `/sync/pull`, una query de cada módulo.
- Login NextAuth (web) — valida el adapter.
- `docker compose --profile app build` y arranque local del stack.

## 4. Riesgos principales

| Riesgo | Mitigación |
|--------|------------|
| `@auth/prisma-adapter` incompatible con cliente v7 | Resolverlo en Fase 0 antes de comprometerse |
| ESM rompe configs de build (postcss/tailwind/next) | Fase 1 aislada; revertible sola |
| Timeouts por defaults distintos del pool del adapter `pg` | Configurar el `PrismaPg` explícitamente |
| Imports olvidados en los 35 archivos | `tsc` los detecta todos |
| Docker: cliente no encontrado en runtime | Verificar con build local del stack antes de prod |

## 5. Recomendación

No hay urgencia: Prisma 6 tiene soporte vigente. Conviene abordar 6 → 7 cuando
haya una ventana sin features en vuelo, en su propia branch, siguiendo las
fases anteriores y **mergeando solo tras un build local del stack Docker**
verificado. La Fase 0 (spike de NextAuth) debería hacerse primero para no
empezar el resto a ciegas.
