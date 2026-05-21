# Mobile Backend API — Diet Plans Catalog

> **Scope**: catálogo estático de tipos de dieta (`DietPlan` enum). Consumido por M5.
>
> **Auth**: `Authorization: Bearer <accessJwt>`.
>
> **Última actualización**: 2026-05-21 — validación contra `code/lib/nutrition/diet-plans-catalog.ts` en `main`.
>
> **Estado de despliegue**: implementado en `main` desde PR #46 (mergeado 2026-05-21 00:06 UTC). Disponible en producción tras `make prod-build` en el host. **Sin migración**: es una constante en runtime (`code/lib/nutrition/diet-plans-catalog.ts`), no hay tabla seedeada.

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

**200 OK** — set completo de 7 items en este orden exacto:

| `plan` | `name` | `icon` | `macros` (P / C / F %) | `calorieAdjustment` |
|---|---|---|---|---|
| `BALANCED` | Balanced | 🥗 | 25 / 50 / 25 | 0 |
| `KETO` | Keto | 🥑 | 25 / 5 / 70 | 0 |
| `MEDITERRANEAN` | Mediterranean | 🐟 | 20 / 50 / 30 | 0 |
| `HIGH_PROTEIN` | High Protein | 🍗 | 40 / 35 / 25 | 0 |
| `LOW_CARB` | Low Carb | 🥦 | 30 / 20 / 50 | 0 |
| `VEGAN` | Vegan | 🌱 | 20 / 55 / 25 | 0 |
| `VEGETARIAN` | Vegetarian | 🥚 | 22 / 53 / 25 | 0 |

> ⚠️ **Drift vs cliente A4**: el cliente asumió `KETO` con icono 🥩. El backend usa **🥑** (aguacate). Otros iconos: ajustar en el cliente para alinear con la grid renderizada.

Ejemplo de respuesta JSON (truncada a 2 items por brevedad):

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

### Sobre el slot `CUSTOM`

El enum Prisma `DietPlan` tiene **8** valores: los 7 listados arriba **+ `CUSTOM`**. El endpoint `/diet-plans/catalog` devuelve **solo los 7 fijos** — no incluye `CUSTOM` porque no tiene macros/icon predefinidos.

✅ **Confirmación**: el cliente pinta el slot `CUSTOM` por su cuenta (8º card en la grid M5-E con icono y CTA propios). Cuando el user crea uno custom, se persiste como `userNutritionPreference.dietPlan = "CUSTOM"` + macros guardados en el propio `NutritionGoal`/`UserNutritionPreference`.

### Sobre `calorieAdjustment`

Fijo en **0** para los 7 planes hoy. Se incluye en el DTO como placeholder para futuras variantes "cutting" / "bulking" sin breaking change. El cliente puede ignorarlo o sumarlo al TDEE — ambas opciones son válidas con el valor actual (0).

---

## Curl fixture (QA manual)

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/diet-plans/catalog" | jq
```

Respuesta esperada: 200 con 7 items + ETag. El ETag es **estable entre deploys** mientras la constante no cambie — útil para cachearlo agresivamente.

---

## Resumen de respuestas a las 5 confirmaciones del cliente

| # | Pregunta del cliente | Realidad en `main` |
|---|---|---|
| 1 | Macros fijos de los 6 planes restantes | ✅ Listados en la tabla de §Response |
| 2 | `calorieAdjustment` fijo en 0 | ✅ Sí — placeholder para futuro |
| 3 | `icon` emoji literal por plan | ✅ Listados en tabla. ⚠️ KETO=🥑 no 🥩 |
| 4 | Tabla seedeada o runtime | ✅ **Runtime constant** (no migration); el cliente nunca toca DB |
| 5 | CUSTOM lo pinta el cliente | ✅ Correcto — backend solo devuelve los 7 fijos |

---

## Referencias

- `code/app/api/mobile/diet-plans/catalog/route.ts` — handler.
- `code/lib/nutrition/diet-plans-catalog.ts` — constante con los 7 planes.
- `code/prisma/schema.prisma` — enum `DietPlan`.
