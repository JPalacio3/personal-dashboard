# Fase D2 — Food Rating (semáforo) + AI Photo Logging

**Fecha:** 2026-05-07
**Branch:** `feature/nutrition-d2-food-rating-ai-logging`
**Track:** Nutrition (inspiración Lifesum)

## Resumen

Entrega dos features de la fase D2:

1. **Food rating tipo semáforo** — Heurística determinista que clasifica cada `FoodItem` como GREEN/YELLOW/RED + un score 0-100. Calculada en `createMeal`/`updateMeal` (server-side, persistida) y previsualizada en vivo en el formulario.
2. **AI logging multi-canal** — Pipeline para crear comidas a partir de foto, voz o texto vía un webhook n8n usando las credenciales del usuario almacenadas en `AICredential`. Persistida en la tabla `MealAiLog` para auditoría y polling.

El usuario gana dos cosas: (a) feedback visual instantáneo sobre la calidad nutricional de cada alimento que registra y (b) un atajo conversacional para registrar comidas sin tener que llenar 7 campos por alimento.

## Cambios de schema

Migration: `20260507000905_add_food_rating_and_ai_logs`

- Nuevo enum `FoodRating { GREEN, YELLOW, RED }`
- `food_items.rating FoodRating?` + `food_items.rating_score Float?`
- Nuevo modelo `MealAiLog` (`meal_ai_logs`) con relaciones a `User` (cascade) y `Meal` (set null al borrar)
- Indexes: `(userId, status, createdAt)` y `(mealId)`

## Archivos creados

- `code/lib/nutrition/food-rating.ts` — `computeFoodRating` (per-100g normalization, 4 componentes ponderados, bandas 70/45)
- `code/lib/nutrition/ai-logger.ts` — `createAiLog`, `processAiLog`, `parseAiResponse`, tipos `ParsedFoodItem`/`ParsedAiResponse`
- `code/app/api/nutrition/ai-log/route.ts` — POST (Zod-validated, 202 Accepted)
- `code/app/api/nutrition/ai-log/[id]/route.ts` — GET (polling)
- `code/components/nutrition/ai/PhotoUpload.tsx` — captura cámara o galería con preview, cap 5MB
- `code/components/nutrition/ai/VoiceRecord.tsx` — MediaRecorder API, cap 60s, audio playback antes de enviar
- `code/components/nutrition/ai/AiSuggestionsReview.tsx` — lista editable de foods detectados con badges de rating en vivo
- `code/components/nutrition/ai/AiLoggingHub.tsx` — orquestador (modos selecting → submitting → polling → ready/error)
- `code/prisma/migrations/20260507000905_add_food_rating_and_ai_logs/migration.sql`

## Archivos modificados

- `code/prisma/schema.prisma` — enum + columnas + modelo MealAiLog + relaciones en User/Meal
- `code/app/dashboard/nutrition/actions.ts` — `createMeal` y `updateMeal` calculan y persisten `rating`/`ratingScore`
- `code/components/nutrition/MealForm.tsx` — integra `AiLoggingHub` arriba del `QuickMealBar`; nuevo handler `handleAiSuggestions` reemplaza foodItems con sugerencias aceptadas
- `code/components/nutrition/CollapsibleFoodCard.tsx` — badge de rating live (calculado client-side desde los inputs)
- `code/lib/audit/logger.ts` — nuevas acciones `AI_MEAL_LOG_REQUESTED`, `AI_MEAL_LOG_PROCESSED`, `AI_MEAL_LOG_FAILED`

## Verificación

- [x] Migration aplicada (`npx prisma migrate status` limpio)
- [x] `npx tsc --noEmit` pasa
- [x] `npm run lint` pasa (cero errores)
- [x] `npm run build` compila (44s)
- [x] Heurística RED para carbos altos sin proteína (carbs=60g/100g → score 36 → RED)
- [x] Path unhappy: usuario sin AICredential activa → respuesta `FAILED` con mensaje accionable, mostrado inline en `AiLoggingHub`
- [ ] **Manual pendiente** — requiere flow `ai-meal-logger` importado en n8n (ver "Próximos pasos")

## Decisiones / trade-offs

### 1. `nutrition/new/page.tsx` no se tocó; AiLoggingHub vive dentro de `MealForm`

El plan pedía añadir las opciones AI en `new/page.tsx` "arriba del form manual". Como esa página solo renderiza `<MealForm />`, integré `AiLoggingHub` adentro de `MealForm`, encima de `QuickMealBar`. Beneficios: el hub sólo aparece en modo creación (no edición), la lógica de "aplicar sugerencias" usa `useFieldArray` directo, y la página queda agnóstica. Si en el futuro se quiere reutilizar AI logging fuera del form (ej. desde el dashboard home), se puede extraer en un layout-level component.

### 2. `QuickMealBar` no se modificó; los 4 botones viven en `AiLoggingHub`

El plan listaba "modificar `QuickMealBar.tsx` — botones 📷/🎤/⌨️/📝 Manual". Al separar AI logging en su propio hub, los 4 modos quedaron mejor encapsulados ahí (📷📷🎤⌨️ son botones explícitos; "📝 Manual" es la UI del form per se cuando AI está colapsado). `QuickMealBar` mantiene su responsabilidad única (chips de comidas recientes).

### 3. Webhook único para los 3 input types

En vez de tener `logMealFromPhoto`/`logMealFromVoice`/`logMealFromText` separados, hay un solo `processAiLog(logId, payload)` que despacha contra `/webhook/ai-meal-logger`. n8n se encarga de ramificar internamente:
- `inputType=PHOTO` → Gemini Vision / Claude Vision
- `inputType=VOICE` → Whisper para transcribir → mismo prompt que TEXT
- `inputType=TEXT` → LLM con prompt "extrae foods"

Beneficio: la API y el cliente no dependen del provider; cambiar de Gemini a Claude se hace en n8n sin tocar código.

### 4. Subida de medios como base64 data URL en JSON

Para evitar storage infra (Supabase, S3) en este PR, foto y audio se mandan como `data:image/jpeg;base64,…` o `data:audio/webm;base64,…` directo en el body JSON. Cap de 5MB para fotos y 60s para audio mantiene el payload bajo 7MB. La columna `MealAiLog.inputUrl` guarda `"[redacted]"` — no persistimos los bytes (privacidad + size). Si la base64 base se vuelve un cuello de botella, se migra a presigned URLs sin tocar el contrato del cliente.

### 5. Recompute server-side en `createMeal`/`updateMeal`, preview client-side en `CollapsibleFoodCard`

El rating persistido es la fuente de verdad y se calcula en el server. El preview en el form usa la misma función para feedback inmediato; al guardar, el server recalcula y persiste. Esto evita drift y permite cambiar la heurística sin migrar datos (ejecutando un job de re-rating si hace falta).

### 6. Calibración del umbral RED a 20g/100g de azúcar

El plan pedía "alto azúcar (>20g/100g) → RED". La heurística actual usa carbs (no sugar específicamente, no tenemos esa columna) ponderado contra proteína. A 20g/100g exactos sin proteína el score puede caer en YELLOW si calorías son bajas. A 50g+/100g (refrescos, dulces) el rating es consistentemente RED. Para distinguir azúcar de carbos complejos haría falta un campo `sugar` separado en `FoodItem` — fuera de scope de D2.

## Próximos pasos

### Inmediatos (para que D2 sea utilizable end-to-end)

1. **Importar el flow `ai-meal-logger` en n8n** con tres branches:
   - PHOTO: Gemini Vision con prompt "lista los alimentos visibles con cantidades estimadas y macros"
   - VOICE: Whisper → mismo prompt que TEXT
   - TEXT: LLM con prompt "extrae los alimentos del texto"
   - Output JSON: `{ foods: [{ name, quantity, unit, calories, protein, carbs, fats }] }`

2. **Smoke test manual** una vez configurado el webhook:
   - `npm run dev` + login en `/dashboard/nutrition/new`
   - Probar los 3 modos
   - Verificar que el badge de rating aparece en `CollapsibleFoodCard` mientras se editan macros

### Habilita

- **D3 (Life Score + Meal Plans + Fitness-Nutrition Sync)** — usa el rating como insumo del life score semanal y la pipeline AI como entrada para meal plan parsing.
