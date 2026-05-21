# Mobile Backend API — Diet Plans Catalog

> **Scope**: catálogo estático de tipos de dieta (`DietPlan` enum). Consumido por M5.
>
> **Auth**: `Authorization: Bearer <accessJwt>`.
>
> **Última actualización**: 2026-05-20.

---

## ¿Por qué endpoint dedicado y no `/api/mobile/catalog`?

`DietPlan` es un enum de Prisma, no una tabla — no vive en `catalog_items`. Mezclarlo rompería el modelo: `catalog_items.id` es cuid, los planes son strings (`BALANCED`, `KETO`, etc.). El endpoint dedicado evita la fricción.

---

## `GET /api/mobile/diet-plans/catalog`

Lista los 7 planes de dieta soportados con macros y delta calórico.

### Request

```http
GET /api/mobile/diet-plans/catalog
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
      "plan": "BALANCED",
      "name": "Balanced",
      "description": "Distribución equilibrada de macros para mantenimiento.",
      "icon": "🥗",
      "macros": { "proteinPct": 25, "carbsPct": 50, "fatPct": 25 },
      "calorieAdjustment": 0
    },
    {
      "plan": "KETO",
      "name": "Keto",
      "description": "Bajo en carbohidratos, alto en grasas para cetosis.",
      "icon": "🥑",
      "macros": { "proteinPct": 25, "carbsPct": 5, "fatPct": 70 },
      "calorieAdjustment": 0
    }
  ]
}
```

**304 Not Modified** — si `If-None-Match` coincide. El ETag se calcula al boot del servidor (hash sha1 del catálogo serializado); cambia solo si el deploy actualiza la constante.

### Shape

| Campo | Tipo | Notas |
|---|---|---|
| `plan` | enum `DietPlan` | `BALANCED` \| `KETO` \| `MEDITERRANEAN` \| `HIGH_PROTEIN` \| `LOW_CARB` \| `VEGAN` \| `VEGETARIAN` |
| `name` | `string` | Display name |
| `description` | `string` | Texto corto |
| `icon` | `string` | Emoji literal |
| `macros` | `{ proteinPct, carbsPct, fatPct }` | Porcentajes que suman 100 |
| `calorieAdjustment` | `number` | Delta sobre TDEE (kcal). 0 = mantenimiento |

> **No incluido en el MVP**: `sampleMeals`. Si el cliente lo necesita en M5, se agrega como follow-up.

---

## Referencias

- `code/app/api/mobile/diet-plans/catalog/route.ts` — handler.
- `code/lib/nutrition/diet-plans-catalog.ts` — constante con los 7 planes.
- `code/prisma/schema.prisma` — enum `DietPlan`.
