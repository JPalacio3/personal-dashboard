# Mobile M4 — Backend deliverables

**Fecha**: 2026-05-20
**Branch**: `feature/mobile-m4-backend`
**Sprint**: M4 (Achievements + Water + Body Measurements) del cliente KMM.

---

## Contexto

El cliente móvil arranca M4 y necesita 4 entidades del backend cableadas. Decisión arquitectónica acordada con el equipo mobile:

| Entidad | Ruta | Razón |
|---|---|---|
| `body_measurement` | **Sync MVP** | Tiene `updatedAt` + `deletedAt` → encaja en LWW del handler actual. |
| `user_achievement` | **REST** | Sin `updatedAt` en el modelo. PUT `notified` es suficiente. |
| `achievement` (catálogo) | **REST** | `Achievement` es modelo propio, no `CatalogItem`. Endpoint dedicado evita FK roto. |
| `water_intake` | **REST** | Hard delete, sin `updatedAt`. Quick-actions encajan en POST/DELETE. |
| `water_goal` | **REST** | Singleton por user (`userId @unique`). |
| `diet_plan` (catálogo) | **REST** | Enum, no tabla. Endpoint dedicado. |

---

## Cambios en este PR

### 1. Sync — `body_measurement` registrado

**Archivo**: `code/lib/sync/entities.ts`

- Agregado a `SyncEntityName` union.
- Agregada entry a `SYNC_ENTITIES` con `userScoped: true, order: 1`.

El push handler usa `isOwnedByUser()` que para entidades userScoped solo compara `row.userId === userId` — no hace falta tocar ese código. El pull handler ya soporta soft delete vía `deletedAt`.

### 2. Achievements REST

| Endpoint | Método | Archivo |
|---|---|---|
| `/api/mobile/achievements` | GET | `app/api/mobile/achievements/route.ts` |
| `/api/mobile/achievements/{id}/notified` | PUT | `app/api/mobile/achievements/[id]/notified/route.ts` |
| `/api/mobile/achievements/catalog` | GET | `app/api/mobile/achievements/catalog/route.ts` |

Validación: `code/lib/validations/mobile-achievements.ts`.

ETag: `sha1(maxUnlockedAt:count)` para el GET de usuario; `sha1(maxUpdatedAt:count)` para el catálogo.

### 3. Water REST

| Endpoint | Método | Archivo |
|---|---|---|
| `/api/mobile/water/intakes` | GET, POST | `app/api/mobile/water/intakes/route.ts` |
| `/api/mobile/water/intakes/{id}` | DELETE | `app/api/mobile/water/intakes/[id]/route.ts` |
| `/api/mobile/water/goal` | GET, PUT | `app/api/mobile/water/goal/route.ts` |

Validación: `code/lib/validations/mobile-water.ts`. `source` es string libre `<= 32` chars (no enum).

### 4. Diet Plans catálogo

| Endpoint | Método | Archivo |
|---|---|---|
| `/api/mobile/diet-plans/catalog` | GET | `app/api/mobile/diet-plans/catalog/route.ts` |

Constante con los 7 planes en `code/lib/nutrition/diet-plans-catalog.ts`. KETO = 25/5/70. ETag pre-calculado al boot.

### 5. Docs

- `docs/mobile/SYNC_ENTITIES.md` — agregada §3.16 `body_measurement` + entrada #16 en la tabla del §2 + constante Kotlin actualizada.
- `docs/mobile/BACKEND_API_ACHIEVEMENTS.md` — nuevo.
- `docs/mobile/BACKEND_API_WATER.md` — nuevo.
- `docs/mobile/BACKEND_API_DIET_PLANS.md` — nuevo.

---

## Decisiones cerradas con el cliente (no hay migración en este PR)

- **`UserAchievement.updatedAt`** — NO se agrega. REST es suficiente; cuando se necesite cache invalidation cross-device se reabrirá.
- **`Achievement.rarity` / `points`** — fuera de scope.
- **`data.kind` FCM** — `SCREAMING_SNAKE_CASE` (`ACHIEVEMENT_UNLOCKED`, `WATER_REMINDER`). Sin mapeo; sender directo del enum.
- **`water_intake.source`** — string libre con max 32 chars.
- **`exerciseSlug` resuelve contra `catalog_items.slug WHERE catalog_type = 'exercise_category'`** (no `exercise_type` — naming histórico inconsistente que el cliente debe corregir en su mapeo local).
- **`water.reminder` scheduling** — cliente (WorkManager local), no cron server.

---

## Pre-commit

- `npm run build` — OK
- `npm run lint` — OK
- `npx tsc --noEmit` — OK

No requiere migración Prisma. No toca `.env`. No toca seeds (los Achievement ya están seedeados).

---

## Próximos pasos (no en este PR)

1. Cliente registra mappers para `body_measurement` (M4-A).
2. Cliente cablea `achievements` REST contra el `MockEngine` mientras se hace QA del backend.
3. Si en M4 se descubre que el cliente requiere `updatedAt` en `UserAchievement` (cache invalidation cross-device), abrir migración.
