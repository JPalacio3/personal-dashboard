# Upgrade Prisma 5.22.0 → 6.19.3

**Fecha:** 2026-05-16
**Branch:** `chore/prisma-6-upgrade`

## Contexto

Prisma notificó la disponibilidad de la 7.8.0. El salto 5 → 7 son dos majors
con perfiles de riesgo muy distintos, así que se decidió subir **primero a 6**
(contenido, bajo riesgo) y planificar 6 → 7 aparte (ver
`docs/2026-05-16-prisma-7-migration-plan.md`).

## Auditoría previa

El proyecto no usaba ningún patrón afectado por los breaking changes de v6:

| Breaking change v6 | ¿Aplica? |
|--------------------|----------|
| Node.js ≥ 18.18 / 20.9 | ✅ ya en Node 20.20.2 |
| TypeScript ≥ 5.1 | ✅ ya en TS 5.9.3 |
| `Bytes` → `Uint8Array` | ❌ no hay campos `Bytes` en el schema |
| m-n implícitas → PK en tabla de relación | ❌ no hay relaciones m-n implícitas |
| `fullTextSearch` (preview) | ❌ no se usa |
| `NotFoundError` eliminado | ❌ no se usa (no aparece en el código) |
| Palabras reservadas `async`/`await`/`using` como modelo | ❌ ningún modelo afectado |

## Cambios realizados

| Archivo | Cambio |
|---------|--------|
| `code/package.json` | `prisma` y `@prisma/client`: `^5.22.0` → `^6.19.3` |
| `code/package-lock.json` | Resolución de dependencias actualizada |
| `code/Dockerfile` | CLI global fijado: `prisma@5.22.0` → `prisma@6.19.3` (línea 87) — evita mismatch CLI/cliente en el `migrate deploy` del contenedor |

**Sin cambios de código fuente, sin cambios de schema y sin nueva migración:**
`prisma migrate dev` reportó *"Already in sync, no schema change"* — v6 no
generó ningún `ALTER` (confirma la ausencia de m-n implícitas).

## Verificación

- `npx prisma generate` → Prisma Client v6.19.3 generado.
- `npx prisma migrate dev` → DB en sync, sin migración pendiente.
- `npx tsc --noEmit` → sin errores.
- `npm run lint` → limpio.
- `npm run build` → exit 0, *compiled successfully*.

## Despliegue

Upgrade aditivo y sin migración. Secuencia normal en producción tras el merge:
`make backup → make down → make pull → make up`. El `make up` reconstruye la
imagen, que ya instala el CLI v6.19.3.

## Siguiente paso

`docs/2026-05-16-prisma-7-migration-plan.md` — plan por fases para 6 → 7
(ESM, driver adapters, generador `prisma-client`, `prisma.config.ts`).
