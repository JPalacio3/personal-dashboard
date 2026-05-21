# Mobile Backend API — Achievements

> **Scope**: endpoints REST consumidos por el cliente Android (KMM) para M4-C (Achievements).
>
> **Auth**: todos los endpoints requieren `Authorization: Bearer <accessJwt>` emitido por `/api/mobile/auth/refresh`.
>
> **Última actualización**: 2026-05-20 — sprint M4.

---

## ¿Por qué REST y no sync?

`UserAchievement` no tiene `updatedAt` (solo `unlockedAt` + `notified`). El handler de sync (`code/lib/sync/pull-handler.ts`) requiere `updatedAt` para LWW, así que esta entidad va por REST. Achievements del catálogo (`Achievement`) tampoco entran al sync — son globales (system), se exponen como catálogo dedicado.

---

## 1. `GET /api/mobile/achievements`

Lista los `UserAchievement` del usuario autenticado.

### Request

```http
GET /api/mobile/achievements
Authorization: Bearer <accessJwt>
If-None-Match: "<etag>"     # opcional
```

### Response

**200 OK** — set completo (cliente debe reemplazar tabla local):

```json
{
  "etag": "\"abc123…\"",
  "items": [
    {
      "id": "ckxxx",
      "userId": "cluser",
      "achievementId": "ckxxx",
      "unlockedAt": "2026-05-20T14:32:00.000Z",
      "progress": 1.0,
      "metadata": { "workoutId": "ckyyy" },
      "notified": false
    }
  ]
}
```

**304 Not Modified** — si `If-None-Match` matchea el ETag actual.

**401 Unauthorized** — token inválido / device revocado.

### Detalles del ETag

Hash `sha1` de `${maxUnlockedAt}:${count}`. Cambia cuando:
- Aparece un nuevo unlock (cron de logros / trigger manual).
- Se elimina un unlock (no debería pasar).

Si el cliente solo cambia `notified` vía PUT, el ETag **no cambia** — esto es intencional: el `notified` lo controla el cliente y no necesita invalidar listados de otros devices del mismo usuario.

---

## 2. `PUT /api/mobile/achievements/{id}/notified`

Marca un `UserAchievement` como notificado (toast ya mostrado). Idempotente.

### Request

```http
PUT /api/mobile/achievements/ckxxx/notified
Authorization: Bearer <accessJwt>
Content-Type: application/json

{ "notified": true }
```

`notified` debe ser literal `true`. El cuerpo es validado con Zod (`UpdateNotifiedRequest`).

### Response

**200 OK**:

```json
{
  "item": {
    "id": "ckxxx",
    "userId": "cluser",
    "achievementId": "ckxxx",
    "unlockedAt": "2026-05-20T14:32:00.000Z",
    "progress": 1.0,
    "metadata": { "workoutId": "ckyyy" },
    "notified": true
  }
}
```

**400 Bad Request** — `notified` no es `true`.

**404 Not Found** — `id` no existe o pertenece a otro usuario (mismo código para no filtrar existencia ajena).

---

## 3. `GET /api/mobile/achievements/catalog`

Catálogo global de logros (modelo `Achievement`). Sirve para resolver `achievementId → { name, description, icon, threshold }` en el cliente.

### Request

```http
GET /api/mobile/achievements/catalog
Authorization: Bearer <accessJwt>
If-None-Match: "<etag>"     # opcional
```

### Response

**200 OK**:

```json
{
  "etag": "\"…\"",
  "items": [
    {
      "id": "ckxxx",
      "code": "FIRST_WORKOUT",
      "name": "Primer entrenamiento",
      "description": "Completa tu primer workout",
      "category": "GYM",
      "icon": "🏋️",
      "threshold": { "kind": "WORKOUT_COUNT", "count": 1 },
      "sortOrder": 0,
      "isActive": true
    }
  ]
}
```

**304 Not Modified** — si `If-None-Match` coincide.

### `category` (enum `AchievementCategory`)

`GYM` | `CARDIO` | `STRENGTH` | `NUTRITION_STREAK` | `NUTRITION_GOAL_HIT` | `FINANCE_BUDGET_HIT` | `FAMILY_EVENT_HOST` | `GENERAL`.

### `icon`

Emoji literal (no Material name). Default `"🏆"`. Render directo en `Text("🏋️")` en Compose.

### `threshold` (discriminated union, discriminador = `kind`)

Sourceada desde `code/lib/achievements/types.ts`. Variantes activas:

| `kind` | Campos | Descripción |
|---|---|---|
| `WORKOUT_COUNT` | `count: number` | N workouts totales (gym + cardio) |
| `GYM_WORKOUT_COUNT` | `count: number` | N workouts tipo `GYM` |
| `CARDIO_WORKOUT_COUNT` | `count: number, cardioType?: "RUNNING"\|"CYCLING"\|"SWIMMING"` | N sesiones cardio (filtradas o totales) |
| `STREAK_DAYS` | `days: number` | Racha de días consecutivos con workout |
| `ONE_RM_VALUE` | `exerciseSlug: string, weightKg: number` | Levantar `weightKg` en ejercicio identificado por slug (ver §3.1) |
| `CARDIO_TOTAL_DISTANCE` | `distanceKm: number, cardioType?: …` | Distancia acumulada |
| `CARDIO_SINGLE_DISTANCE` | `distanceKm: number, cardioType?: …` | Distancia en una sola sesión |
| `CARDIO_BEST_PACE` | `secondsPerKm: number, cardioType: "RUNNING"` | Mejor pace en RUNNING |
| `MEAL_COUNT` | `count: number` | N comidas registradas |
| `NUTRITION_STREAK` | `days: number` | Racha de días consecutivos con metas alcanzadas |
| `BUDGET_HIT_STREAK` | `periods: number` | N períodos consecutivos sin exceder budget |
| `FAMILY_EVENT_COUNT` | `count: number` | N eventos familiares registrados |

> **Regla del cliente**: parsear tolerantemente — si llega un `kind` desconocido (variante futura), ignorar el logro en UI en vez de crashear.

### §3.1 — resolver `exerciseSlug` (kind `ONE_RM_VALUE`)

El `exerciseSlug` matchea contra `catalog_items.slug WHERE catalog_type = 'exercise_category'` (no `exercise_type` — naming histórico inconsistente). El display name es el campo `name` del `CatalogItem` correspondiente. Slugs activos en producción: `bench-press`, `squat`, `deadlift`, `pull-up`, `shoulder-press`.

Render sugerido: `"${threshold.weightKg} kg en ${catalogItem.name}"` → `"100 kg en Bench Press"`.

---

## 4. Notas de implementación cliente

- Tabla local `achievements_catalog.sq` (separada de `catalog_items.sq`): los catálogos no comparten esquema. Guarda el ETag del `/catalog` en `catalog_meta(catalogType TEXT PK, etag TEXT, fetched_at INTEGER)`.
- Tabla local `user_achievements.sq`: refleja la respuesta del `GET /api/mobile/achievements`. Campo extra opcional `synced_at INTEGER` para tracking.
- Cuando el cliente muestra el toast de un nuevo unlock:
  1. Actualizar `user_achievements.notified = 1` localmente.
  2. Disparar PUT `/achievements/{id}/notified`.
  3. Si el PUT falla (offline), reintentar en el siguiente boot.
- Push `ACHIEVEMENT_UNLOCKED`: **el backend NO emite este push hoy**. El engine (`lib/achievements/triggers.ts`) crea el `UserAchievement` con `notified=false` y registra `AuditLog`, pero no llama a `fcm-sender`. El cliente descubre nuevos unlocks haciendo `GET /api/mobile/achievements` al boot / pull-to-refresh / después de acciones que pueden disparar logros (workout/meal/transaction/event creados). Cuando se cablée el dispatch FCM server-side, el cliente recibirá `data.kind = "ACHIEVEMENT_UNLOCKED"` y podrá refrescar de inmediato. Ver [`BACKEND_API_NOTIFICATIONS.md`](./BACKEND_API_NOTIFICATIONS.md) §7.2.

---

## 5. Referencias

- `code/app/api/mobile/achievements/route.ts` — handler GET listado.
- `code/app/api/mobile/achievements/[id]/notified/route.ts` — handler PUT ack.
- `code/app/api/mobile/achievements/catalog/route.ts` — handler GET catálogo.
- `code/lib/validations/mobile-achievements.ts` — Zod schemas.
- `code/lib/achievements/types.ts` — fuente de verdad del discriminated union de `Threshold`.
- `code/prisma/schema.prisma` — modelos `Achievement` y `UserAchievement`.
- `docs/mobile/BACKEND_API_NOTIFICATIONS.md` — definición del kind FCM `ACHIEVEMENT_UNLOCKED`.
