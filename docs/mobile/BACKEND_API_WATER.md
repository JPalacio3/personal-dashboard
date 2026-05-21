# Mobile Backend API — Water (Hydration)

> **Scope**: endpoints REST consumidos por el cliente Android (KMM) para M4-B (Water).
>
> **Auth**: `Authorization: Bearer <accessJwt>`.
>
> **Última actualización**: 2026-05-21 — validación de shapes y rangos contra el código en `main`.
>
> **Estado de despliegue**: implementado en `main` desde PR #46 (mergeado 2026-05-21 00:06 UTC). Disponible en producción tras `make prod-build` en el host. Sin migración Prisma.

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

**ETag/304: SOPORTADO** — `sha1(maxCreatedAt:count)`. Cambia con cualquier insert/delete del rango. Si el cliente prefiere no usar `If-None-Match`, lo omite y siempre obtiene 200 con el set completo (no rompe nada).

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

Validación (Zod `CreateWaterIntakeRequest` en `code/lib/validations/mobile-water.ts`):

| Campo | Constraint | Notas |
|---|---|---|
| `date` | `YYYY-MM-DD` (regex estricta) | UTC midnight; el server normaliza a inicio de día |
| `amountMl` | `int().positive().max(10000)` | rango **`1..10000`** — un solo intake puede ir hasta 10 L (no 5 L). Sin floor min de 250 ni similar |
| `source` | `string?` libre, `<= 32` chars | opcional; sin enum estricto |

**Valores conocidos para `source`** (no enum estricto): `manual`, `reminder`, `preset:250`, `preset:500`, `preset:750`, `widget`, `import:fitbit`. El cliente puede inventar nuevos canales sin migración.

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

**404 Not Found** — id no existe **o** no pertenece al user. **NO es idempotente silencioso**: si el cliente borra dos veces el mismo id, la segunda llamada devuelve 404 (no 204). El cliente puede tratar 404 como "ya no existe → estado local consistente" y no mostrar error al user.

> ⚠️ **Drift vs cliente**: la asunción "cliente acepta 200/204, idempotente" es parcialmente cierta — el código de éxito es 204, pero un id inexistente devuelve 404. Si necesitas idempotencia silenciosa, el cliente puede ignorar 404 en este endpoint específico.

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

Validación (Zod `UpdateWaterGoalRequest` en `code/lib/validations/mobile-water.ts`):

| Campo | Constraint | Notas |
|---|---|---|
| `dailyGoalMl` | `int().positive().max(20000)` | rango **`1..20000`** — sin floor mínimo de 500 (cliente decide UX en el form) |
| `reminderIntervalHours` | `int().min(1).max(24)` | rango **`1..24`** — admite hasta 24 h (no 12) |

### Response

**200 OK** — fila completa actualizada (upsert; nunca falla por inexistencia).

**400 Bad Request** — body inválido (rangos fuera de los anteriores, tipo incorrecto, etc.).

> ⚠️ **Drifts vs cliente A4**:
> - `dailyGoalMl`: el cliente sugirió rango `500..10000`; el server acepta `1..20000`. El cliente puede aplicar su propio floor/ceil en el form sin romper nada (todo lo que pase será aceptado mientras esté en `1..20000`).
> - `reminderIntervalHours`: el cliente sugirió `1..12`; el server acepta `1..24`. Si el WorkManager local solo soporta `1..12`, el cliente debe enforcear ese límite client-side (el server no lo rechazará).

---

## 6. Push `WATER_REMINDER`

El recordatorio de hidratación se programa **del lado cliente** con WorkManager (`PeriodicWorkRequest`) usando `reminderIntervalHours` leído vía §4. No hay cron server-side.

Cuando el cliente quiere mostrar una notificación local, usa el kind `WATER_REMINDER` (alineado con `data.kind` en el resto del stack FCM, ver `BACKEND_API_NOTIFICATIONS.md`). No requiere endpoint adicional — es 100% local.

---

## 7. Curl fixtures (QA manual)

Para smoke E2E antes de instalar APK. Reemplaza `$TOKEN` por un access JWT mobile (obtenido vía `/api/mobile/auth/refresh`).

```bash
# Listar intakes del día
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/water/intakes?date=2026-05-21" | jq

# Crear intake
curl -sS -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"date":"2026-05-21","amountMl":500,"source":"preset:500"}' \
  "https://dashboard.malacaran8n.uk/api/mobile/water/intakes" | jq

# Borrar intake (404 si no existe)
curl -sS -X DELETE -H "Authorization: Bearer $TOKEN" -w "\n%{http_code}\n" \
  "https://dashboard.malacaran8n.uk/api/mobile/water/intakes/<id>"

# Leer goal (puede devolver {item:null})
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/water/goal" | jq

# Upsert goal
curl -sS -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"dailyGoalMl":2500,"reminderIntervalHours":3}' \
  "https://dashboard.malacaran8n.uk/api/mobile/water/goal" | jq
```

**No hay endpoint de seed para QA** (ej. "crear 5 intakes de prueba"). Si lo necesitan, abrir issue — se agrega como `POST /api/mobile/qa/seed-water` gated detrás de `CRON_SECRET` o un flag `QA_SEED_ENABLED`.

---

## 8. Resumen de respuestas a las 6 confirmaciones del cliente

| # | Pregunta del cliente | Realidad en `main` |
|---|---|---|
| 1 | `source` libre, `z.string().max(32)` | ✅ Exacto. Valores conocidos en §2 |
| 2 | `amountMl` > 0 y ≤ 5000 | ⚠️ Server acepta `1..10000` (no 5000). El cliente puede aplicar 5000 client-side |
| 3 | `dailyGoalMl` 500..10000 | ⚠️ Server acepta `1..20000`. Sin floor min |
| 4 | `reminderIntervalHours` 1..12 | ⚠️ Server acepta `1..24`. WorkManager local decide el cap |
| 5 | GET intakes con ETag/304 | ✅ Soportado (sha1(maxCreatedAt:count)) |
| 6 | DELETE siempre 204 (idempotente) | ⚠️ 204 en éxito, **404** si id ausente/ajeno. Cliente puede tratar 404 como "ya no existe" |

---

## 9. Referencias

- `code/app/api/mobile/water/intakes/route.ts` — GET + POST.
- `code/app/api/mobile/water/intakes/[id]/route.ts` — DELETE.
- `code/app/api/mobile/water/goal/route.ts` — GET + PUT.
- `code/lib/validations/mobile-water.ts` — Zod schemas.
- `code/prisma/schema.prisma` — modelos `WaterIntake` y `WaterGoal`.
