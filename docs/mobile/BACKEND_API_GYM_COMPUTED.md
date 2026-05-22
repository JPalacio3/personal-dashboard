# Mobile Backend API — Gym Computed (read-only snapshot)

> **Scope**: entidades de gym **computadas por backend** que el cliente solo lee: records de 1RM, racha de entrenamiento, splits de cardio y zonas de FC.
>
> **Auth**: `Authorization: Bearer <accessJwt>` (vía `handleMobileAuth`). Token ausente/expirado/revocado → **401**.
>
> **Última actualización**: 2026-05-22 — creado en `feat/mobile-gym-computed`.

---

## ¿Por qué un endpoint dedicado y no el `/sync/pull`?

Estas 4 tablas **no encajan en el sync incremental**:

- `cardio_splits`, `cardio_heart_rate_zones`, `one_rm_records` **no tienen `updatedAt`/`deletedAt`** — el `pull-handler` filtra y ordena por `updatedAt`, así que registrarlas ahí lo haría crashear.
- Son **derivadas/computadas** por el backend (1RM tras cada set, racha tras cada workout, splits/zonas al guardar cardio). El cliente no las escribe.

Por eso van por un endpoint **read-only** con **snapshot completo**: el cliente llama y **reemplaza** su copia local (no hace merge incremental, no envía cambios). No abre superficie de escritura (a diferencia de registrarlas en `SYNC_ENTITIES`, que las expondría también al `push`).

---

## `GET /api/mobile/gym/computed`

### Request

```http
GET /api/mobile/gym/computed
Authorization: Bearer <accessJwt>
```

### Response — 200 OK

```jsonc
{
  "serverTime": 1747929600000,        // epoch ms del servidor
  "oneRmRecords": [
    {
      "id": "cuid",
      "exerciseTypeId": "cuid",        // FK a CatalogItem (tipo de ejercicio)
      "value": 142.5,                  // 1RM estimado en kg
      "formula": "EPLEY",              // "EPLEY" | "BRZYCKI" | "LOMBARDI"
      "achievedAt": "ISO8601",
      "sourceExerciseId": "cuid|null", // Exercise que originó el record (o null)
      "createdAt": "ISO8601"
    }
  ],
  "workoutStreak": {                   // null si el user aún no tiene racha
    "id": "cuid",
    "currentStreak": 5,
    "longestStreak": 12,
    "lastWorkoutDate": "ISO8601|null", // frontera de día local (UTC midnight)
    "updatedAt": "ISO8601"
  },
  "cardioSplits": [
    {
      "id": "cuid",
      "sessionId": "cuid",             // FK a CardioSession
      "splitNumber": 1,                // 1-based
      "distance": 1.0,                 // km (run/bike) o m (swim)
      "duration": 300,                 // segundos
      "pace": 5.0,                     // min/km (puede ser null)
      "avgHeartRate": 150,             // bpm (puede ser null)
      "elevationGain": 12.5,           // metros (puede ser null)
      "createdAt": "ISO8601"
    }
  ],
  "heartRateZones": [
    {
      "id": "cuid",
      "sessionId": "cuid",
      "zone": 3,                       // 1..5
      "durationSeconds": 600,
      "percentageInZone": 42.0         // 0..100
    }
  ]
}
```

### Notas de contrato

- **Shape directa** (sin envelope `{item}`), como el resto de endpoints de nutrition. Sin ETag/304.
- **Snapshot completo**: devuelve *todo* el histórico del user para las 4 entidades. El cliente reemplaza su tabla local. Si el volumen de `cardioSplits`/`heartRateZones` crece y hace falta filtrar por ventana, se añade un `?since=` en una iteración posterior (hoy esas tablas no tienen timestamp propio en el caso de zonas, así que el snapshot completo es lo correcto por ahora).
- **`workoutStreak` es objeto único o `null`** (uno por user, `@@unique(userId)`); las otras 3 son arrays.
- Scoping: `oneRmRecords`/`workoutStreak` por `userId` directo; `cardioSplits`/`heartRateZones` por la cadena `session → workout → userId`.

### Códigos

| Código | Significado |
| --- | --- |
| **200** | Snapshot devuelto (arrays vacíos / streak null si no hay datos). |
| **401** | Token ausente/inválido/expirado/revocado. |

---

## Curl fixture (QA manual)

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/gym/computed" | jq
```

---

## Referencias

- `code/app/api/mobile/gym/computed/route.ts` — handler.
- `code/prisma/schema.prisma` — modelos `OneRmRecord`, `WorkoutStreak`, `CardioSplit`, `CardioHeartRateZone`.
- `code/lib/sync/entities.ts` — registro del sync incremental (estas 4 **no** están aquí, a propósito).
