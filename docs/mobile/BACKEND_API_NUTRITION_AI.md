# Mobile Backend API — Nutrition AI (meal log · life score · diet plan apply)

> **Scope**: contrato móvil **real** para AI meal logging, life score y aplicar plan de dieta. Consumido por M5 (Lifesum).
>
> **Auth**: `Authorization: Bearer <accessJwt>` (mismo esquema que el resto de `/api/mobile/*`, vía `handleMobileAuth`).
>
> **Última actualización**: 2026-05-22 — wrappers móviles creados en `feat/mobile-nutrition-ai-endpoints`.
>
> **Estado de despliegue**: ⚠️ **pendiente de merge/deploy**. Hasta entonces, solo existen las rutas web `/api/nutrition/*` (auth por cookie de sesión NextAuth, **no** Bearer).

---

## Contexto: por qué estos wrappers

La lógica de negocio (`lib/nutrition/ai-logger`, `life-score`, `diet-plans`) ya existía como rutas **web** bajo `/api/nutrition/*`, pero esas usan `requireAuth()` → `auth()` de **NextAuth (cookie de sesión)**. El cliente móvil autentica con **Bearer JWT** (`handleMobileAuth`), incompatible con la cookie.

Estos 4 endpoints `/api/mobile/nutrition/*` son wrappers finos: **misma lógica, mismos shapes de respuesta**, solo cambia el transporte de auth y el prefijo de ruta. Lo único que el cliente debe cambiar respecto al contrato web previo es la ruta y el header `Authorization`.

| Endpoint móvil | Método | Lógica reutilizada |
|---|---|---|
| `/api/mobile/nutrition/ai-log` | POST | `createAiLog` + `processAiLog` |
| `/api/mobile/nutrition/ai-log/{id}` | GET | lectura directa de `MealAiLog` |
| `/api/mobile/nutrition/life-score` | GET | `computeWeeklyScore` + `getLifeScoreHistory` |
| `/api/mobile/nutrition/diet-plans/apply` | POST | `applyDietPlan` |

---

## 1) `POST /api/mobile/nutrition/ai-log` — crear (async)

Arranca un request de AI meal logging. Inserta una fila `MealAiLog` (PENDING) y dispara el webhook n8n de forma asíncrona; el cliente **polea** el GET.

### Request

```http
POST /api/mobile/nutrition/ai-log
Authorization: Bearer <accessJwt>
Content-Type: application/json
```

```jsonc
{
  "inputType": "PHOTO" | "VOICE" | "TEXT",       // requerido
  "inputText": "string",                          // requerido SOLO si inputType=TEXT (1..2000)
  "inputDataUrl": "data:image/jpeg;base64,...",   // requerido si PHOTO/VOICE
  "provider": "GEMINI" | "OPENAI" | "CLAUDE" | "HUGGINGFACE"  // opcional
}
```

| Campo | Tipo | Notas |
|---|---|---|
| `inputType` | enum | `PHOTO` \| `VOICE` \| `TEXT` |
| `inputText` | `string` | 1..2000 chars. Requerido si `TEXT`. |
| `inputDataUrl` | `string` | Data URL base64 (`/^data:[\w/+.-]+;base64,/`). Requerido si `PHOTO`/`VOICE`. |
| `provider` | enum | Opcional. Si se omite, usa la credencial AI activa del usuario. |

### Subida de imagen/audio

- **base64 data URL dentro del JSON** (`inputDataUrl`). **No** hay multipart ni URL pre-firmada.
- Límite práctico del cuerpo: **~6MB**. Audio sugerido: m4a, cap 60s.
- El servidor **no persiste los bytes**: guarda `"[redacted]"` en `MealAiLog.inputUrl`. Los bytes solo viajan al webhook n8n.

### Response

| Código | Body | Significado |
|---|---|---|
| **202** | `{ id, status: "PENDING", errorMessage: null }` | Arrancó. **Polear** el GET cada 1.5–2s. |
| **200** | `{ id, status: "FAILED", errorMessage }` | Fallo *esperado* (p.ej. sin credencial AI activa). **No** es error HTTP. |
| **400** | `{ error, details }` | Body inválido (Zod). |
| **401** | `{ error: "unauthorized", message }` | Token ausente/expirado/revocado. |
| **500** | `{ error: "Internal server error" }` | Error interno. |

> ⚠️ Ojo con el caso 200+FAILED: el `POST` puede devolver **200** y aun así haber fallado. Decide siempre por `status`, no por el código HTTP.

---

## 2) `GET /api/mobile/nutrition/ai-log/{id}` — polling

```http
GET /api/mobile/nutrition/ai-log/{id}
Authorization: Bearer <accessJwt>
```

Polear cada **1.5–2s** mientras `status === "PENDING"`.

### Response — 200 OK

```jsonc
{
  "id": "cuid",
  "status": "PENDING" | "PROCESSED" | "FAILED",
  "inputType": "PHOTO" | "VOICE" | "TEXT",
  "provider": "GEMINI" | "OPENAI" | "CLAUDE" | "UNKNOWN",
  "foods": [                       // null hasta PROCESSED
    {
      "name": "string",
      "quantity": 100,             // number (default 100 si la AI no da válido)
      "unit": "g",                 // string (default "g")
      "calories": 250,             // number | null
      "protein": 20,               // number | null
      "carbs": 30,                 // number | null
      "fats": 10                   // number | null
    }
  ],
  "notes": "string | null",
  "errorMessage": "string | null",
  "processedAt": "ISO8601 | null",
  "createdAt": "ISO8601"
}
```

| Código | Significado |
|---|---|
| **200** | Log encontrado. |
| **403** | El log pertenece a otro usuario. |
| **404** | Log inexistente. |
| **401** | Token inválido. |

### Shape de `aiResponse`

En DB `MealAiLog.aiResponse` es `Json` con forma `{ foods: ParsedFoodItem[], notes?: string }`. El GET la **aplana** a `foods`/`notes` en el top level (lo de arriba). El cliente recibe la forma ya **normalizada**: `parseAiResponse()` tolera del lado n8n alias `items`/`foodItems` (lista), `food` (name), `qty`/`amount` (quantity), `kcal`, `proteins`, `carbohydrates`, `fat`, y números como string — pero todo eso ya viene saneado.

> ⚠️ **Cerrar el loop (`mealId`)**: la columna `MealAiLog.mealId` existe pero **no hay endpoint que la escriba** todavía (ni web ni móvil). Si M5 necesita asociar el `Meal` guardado al log, es un follow-up (`PATCH .../ai-log/{id}` con `{ mealId }`).

---

## 3) `GET /api/mobile/nutrition/life-score` — read-only

```http
GET /api/mobile/nutrition/life-score?history=12
Authorization: Bearer <accessJwt>
```

| Query | Tipo | Default | Notas |
|---|---|---|---|
| `history` | int | `0` | Nº de semanas de historial. `0` = solo semana actual. Máx **26**. |

### Response — 200 OK (`history=0` omite el array `history`)

```jsonc
{
  "current": {
    "weekStart": "ISO8601",   // lunes 00:00 UTC
    "weekEnd": "ISO8601",
    "score": 0,               // 0..100
    "breakdown": {
      "foodRatings": 0,       // 0..100  (peso 30%)
      "macroAdherence": 0,    // 0..100  (peso 25%)
      "waterAdherence": 0,    // 0..100  (peso 15%)
      "mealConsistency": 0,   // 0..100  (peso 15%)
      "workoutDays": 0,       // 0..100  (peso 15%)
      "meta": {
        "foodItemCount": 0,
        "daysWithMeals": 0,
        "daysWithGoal": 0,
        "avgWaterMl": 0,
        "waterGoalMl": null,        // number | null
        "workoutDaysCount": 0,      // raw 0..7
        "daysWith3Plus": 0          // raw 0..7
      }
    }
  },
  "history": [ /* WeeklyLifeScore[], más reciente al final */ ]
}
```

- Semana actual: computada **live** (no se persiste).
- Semanas pasadas: persistidas en `LifeScore` (`@@unique(userId, weekStart)`).
- Cliente **solo lee**. Si calcula algo localmente, marcarlo como "preview" hasta el próximo valor del backend.
- `400` si `history` no es int 0..26.

---

## 4) `POST /api/mobile/nutrition/diet-plans/apply`

```http
POST /api/mobile/nutrition/diet-plans/apply
Authorization: Bearer <accessJwt>
Content-Type: application/json
```

```jsonc
{ "plan": "BALANCED"|"KETO"|"MEDITERRANEAN"|"HIGH_PROTEIN"|"LOW_CARB"|"VEGAN"|"VEGETARIAN"|"CUSTOM" }
```

### Response — 200 OK

```jsonc
{
  "success": true,
  "plan": "KETO",
  "goal": { "calories": 2000, "protein": 125, "carbs": 25, "fats": 156 }  // gramos, redondeado
}
```

En una transacción: setea `User.activeDietPlan` + upsert del `NutritionGoal` de **hoy** con el split de macros del plan (preserva calorías existentes; si no hay goal usa el default del plan). Auditado.

| Código | Significado |
|---|---|
| **200** | Aplicado. |
| **400** | `plan` inválido. |
| **401** | Token inválido. |

> El catálogo de los 7 planes (macros %, icon) está en **`GET /api/mobile/diet-plans/catalog`** (ver `BACKEND_API_DIET_PLANS.md`).

---

## n8n `ai-meal-logger` — estado

- El webhook que dispara `processAiLog` es **`${N8N_BASE_URL}/webhook/ai-meal-logger`** (POST).
- **Estado a 2026-05-22**: el proceso n8n responde en `localhost:5678`, pero `/webhook/ai-meal-logger` devuelve **404** → el flow **no está importado/activo**.
- Sin él, **todo** `POST .../ai-log` terminará en `status:FAILED` con *"El webhook 'ai-meal-logger' no existe en n8n. Importa el flow primero."*
- **Acción requerida**: importar y **activar** el flow en n8n antes de probar el AI logging end-to-end.

### Wire format del webhook (server → n8n)

```jsonc
// POST ${N8N_BASE_URL}/webhook/ai-meal-logger
{ "logId", "inputType", "inputText?", "inputDataUrl?", "apiKey", "provider" }
```

Respuesta esperada de n8n (cualquiera de estos alias):
```jsonc
{ "foods":     [{ "name", "quantity", "unit", "calories", "protein", "carbs", "fats" }] }
{ "items":     [ ... ] }   // alias tolerado
{ "foodItems": [ ... ] }   // alias tolerado
```

---

## Curl fixtures (QA manual)

```bash
# 1) Crear log por texto
curl -sS -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"inputType":"TEXT","inputText":"2 huevos y pan tostado"}' \
  "https://dashboard.malacaran8n.uk/api/mobile/nutrition/ai-log" | jq

# 2) Polear (sustituye {id})
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/nutrition/ai-log/{id}" | jq

# 3) Life score con 12 semanas
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://dashboard.malacaran8n.uk/api/mobile/nutrition/life-score?history=12" | jq

# 4) Aplicar plan KETO
curl -sS -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"plan":"KETO"}' \
  "https://dashboard.malacaran8n.uk/api/mobile/nutrition/diet-plans/apply" | jq
```

---

## Referencias

- `code/app/api/mobile/nutrition/ai-log/route.ts` · `ai-log/[id]/route.ts`
- `code/app/api/mobile/nutrition/life-score/route.ts`
- `code/app/api/mobile/nutrition/diet-plans/apply/route.ts`
- `code/lib/validations/mobile-nutrition.ts` — schemas Zod.
- `code/lib/nutrition/ai-logger.ts` · `life-score.ts` · `diet-plans.ts` — lógica reutilizada.
- `code/lib/auth/mobile-middleware.ts` — `handleMobileAuth` (Bearer JWT).
