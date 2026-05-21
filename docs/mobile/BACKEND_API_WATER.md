# Mobile Backend API — Water (Hydration)

> **Scope**: endpoints REST consumidos por el cliente Android (KMM) para M4-B (Water).
>
> **Auth**: `Authorization: Bearer <accessJwt>`.
>
> **Última actualización**: 2026-05-20 — sprint M4.

---

## ¿Por qué REST y no sync?

- `WaterIntake` no tiene `updatedAt`/`deletedAt` (hard delete). El sync MVP exige ambos para LWW.
- `WaterGoal` es **singleton por user** (constraint `userId @unique`). Sync de un solo registro es overkill.
- Quick-actions (`+250`/`+500`/`+750`) y delete-último encajan en REST simple.

---

## 1. `GET /api/mobile/water/intakes`

Lista water intakes del usuario en un día o rango.

### Query (modos mutuamente excluyentes)

```
?date=YYYY-MM-DD                       # un solo día
?from=YYYY-MM-DD&to=YYYY-MM-DD          # rango inclusivo
```

Si pasas ninguno o ambos → **400**.

### Request

```http
GET /api/mobile/water/intakes?date=2026-05-20
Authorization: Bearer <accessJwt>
If-None-Match: "<etag>"
```

### Response

**200 OK**:

```json
{
  "etag": "\"…\"",
  "items": [
    {
      "id": "ckxxx",
      "userId": "cluser",
      "date": "2026-05-20",
      "amountMl": 500,
      "source": "preset:500",
      "createdAt": "2026-05-20T10:15:00.000Z"
    }
  ]
}
```

**304 Not Modified**: si `If-None-Match` coincide.

ETag: `sha1(maxCreatedAt:count)`. Cambia con cualquier insert/delete del rango.

---

## 2. `POST /api/mobile/water/intakes`

Crea un water intake.

### Request

```http
POST /api/mobile/water/intakes
Authorization: Bearer <accessJwt>
Content-Type: application/json

{
  "date": "2026-05-20",
  "amountMl": 500,
  "source": "preset:500"
}
```

Validación (Zod `CreateWaterIntakeRequest`):

| Campo | Constraint |
|---|---|
| `date` | `YYYY-MM-DD` |
| `amountMl` | int positivo, `<= 10000` |
| `source` | `string?` libre, `<= 32` chars |

Valores conocidos para `source` (no enum estricto): `manual`, `reminder`, `preset:250`, `preset:500`, `preset:750`, `widget`, `import:fitbit`. El cliente puede inventar nuevos canales sin migración.

### Response

**201 Created**:

```json
{
  "item": {
    "id": "ckxxx",
    "userId": "cluser",
    "date": "2026-05-20",
    "amountMl": 500,
    "source": "preset:500",
    "createdAt": "2026-05-20T10:15:00.000Z"
  }
}
```

**400 Bad Request** — body inválido.

---

## 3. `DELETE /api/mobile/water/intakes/{id}`

Hard delete (la tabla no soporta soft delete).

### Request

```http
DELETE /api/mobile/water/intakes/ckxxx
Authorization: Bearer <accessJwt>
```

### Response

**204 No Content** — éxito.

**404 Not Found** — id no existe o no es del user.

---

## 4. `GET /api/mobile/water/goal`

Lee la meta de hidratación del user (singleton).

### Request

```http
GET /api/mobile/water/goal
Authorization: Bearer <accessJwt>
```

### Response

**200 OK** (fila existente):

```json
{
  "item": {
    "id": "ckxxx",
    "userId": "cluser",
    "dailyGoalMl": 2000,
    "reminderIntervalHours": 3,
    "updatedAt": "2026-05-20T10:00:00.000Z"
  }
}
```

**200 OK** (sin fila — primer GET de un user nuevo):

```json
{ "item": null }
```

El cliente debe interpretar `null` como "usa defaults" (`dailyGoalMl=2000`, `reminderIntervalHours=3`) o pedir al user que configure.

---

## 5. `PUT /api/mobile/water/goal`

Upsert de la meta. Crea si no existe, actualiza si existe.

### Request

```http
PUT /api/mobile/water/goal
Authorization: Bearer <accessJwt>
Content-Type: application/json

{
  "dailyGoalMl": 2500,
  "reminderIntervalHours": 2
}
```

Validación (Zod `UpdateWaterGoalRequest`):

| Campo | Constraint |
|---|---|
| `dailyGoalMl` | int positivo, `<= 20000` |
| `reminderIntervalHours` | int en `[1, 24]` |

### Response

**200 OK** — fila completa actualizada.

**400 Bad Request** — body inválido.

---

## 6. Push `WATER_REMINDER`

El recordatorio de hidratación se programa **del lado cliente** con WorkManager (`PeriodicWorkRequest`) usando `reminderIntervalHours` leído vía §4. No hay cron server-side.

Cuando el cliente quiere mostrar una notificación local, usa el kind `WATER_REMINDER` (alineado con `data.kind` en el resto del stack FCM, ver `BACKEND_API_NOTIFICATIONS.md`). No requiere endpoint adicional — es 100% local.

---

## 7. Referencias

- `code/app/api/mobile/water/intakes/route.ts` — GET + POST.
- `code/app/api/mobile/water/intakes/[id]/route.ts` — DELETE.
- `code/app/api/mobile/water/goal/route.ts` — GET + PUT.
- `code/lib/validations/mobile-water.ts` — Zod schemas.
- `code/prisma/schema.prisma` — modelos `WaterIntake` y `WaterGoal`.
