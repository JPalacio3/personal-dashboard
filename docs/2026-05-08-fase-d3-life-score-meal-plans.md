# Fase D3 — Life Score + Meal Plans + Fitness-Nutrition Sync

**Fecha:** 2026-05-08
**Branch:** `feature/nutrition-d3-life-score-meal-plans`
**Track:** Nutrition (inspiración Lifesum)

## Resumen

Cierra el track de Nutrición con tres entregas:

1. **Life Score** — puntaje semanal 0-100 que combina calidad de alimentos (D2),
   adherencia a macros, hidratación (D1), consistencia (3+ comidas/día) y días con
   entreno. Persistido por semana ISO; recálculo en vivo para la semana en curso.
2. **Meal Plans** — 7 plantillas de dieta (Balanceado, Keto, Mediterránea, Alta
   proteína, Bajo en carbos, Vegano, Vegetariano) con grid + dialog detalle.
   Aplicar un plan ajusta el `NutritionGoal` de hoy preservando calorías.
3. **Fitness ↔ Nutrition sync** — banner en el form de comidas que muestra
   "Calorías ajustadas hoy: 2200 (workout +400)" leyendo `Workout.caloriesBurned`.

El usuario obtiene un loop completo: registra comidas (D1+D2), se le puntúan,
puede cambiar de plan según objetivo, y al ejercitarse el goal se ajusta solo.

## Cambios de schema

Migration: `20260508013535_add_life_score_and_diet_plans`

- Enum `DietPlan { BALANCED, KETO, MEDITERRANEAN, HIGH_PROTEIN, LOW_CARB, VEGAN, VEGETARIAN, CUSTOM }`
- `User.activeDietPlan DietPlan @default(BALANCED)`
- `NutritionGoal.dietPlan DietPlan?` (snapshot del plan al momento del goal)
- Modelo `LifeScore` con `@@unique([userId, weekStart])`
- Modelo `DietPlanTemplate` con `plan` único + sample meals JSON

Seeds: 7 plans poblados en `diet_plan_templates` (idempotente vía upsert).

## Archivos creados

- `code/lib/nutrition/life-score.ts` — heurística + persistencia + history
- `code/lib/nutrition/diet-plans.ts` — `getPlanMacros`, `macrosToGrams`, `applyDietPlan` (transacción)
- `code/lib/nutrition/fitness-sync.ts` — `getDailyCaloriesAdjustment` (UTC bounds, ignora null)
- `code/prisma/seeds/diet-plans.ts` — 7 plans con sample meals
- `code/components/nutrition/score/LifeScoreCard.tsx` — anillo SVG + breakdown expandible
- `code/components/nutrition/score/LifeScoreHistoryChart.tsx` — LineChart 12 semanas
- `code/components/nutrition/plans/DietPlanCard.tsx` — card con macro bar
- `code/components/nutrition/plans/DietPlanGrid.tsx` — grid + dialog + apply
- `code/components/nutrition/plans/DietPlanDetail.tsx` — detalle con stats + sample meals
- `code/components/nutrition/CaloriesAdjustmentBanner.tsx` — banner del MealForm
- `code/app/dashboard/nutrition/score/page.tsx` — página de Life Score
- `code/app/dashboard/nutrition/plans/page.tsx` — página de planes
- `code/app/api/nutrition/life-score/route.ts` — GET (current + history)
- `code/app/api/nutrition/diet-plans/route.ts` — GET (lista + activePlan)
- `code/app/api/nutrition/diet-plans/apply/route.ts` — POST (Zod, audit)
- `code/app/api/nutrition/goals/today/route.ts` — GET combinado
- `code/prisma/migrations/20260508013535_add_life_score_and_diet_plans/migration.sql`

## Archivos modificados

- `code/prisma/schema.prisma` — enum + modelos + relaciones (User.lifeScores, User.activeDietPlan, NutritionGoal.dietPlan)
- `code/prisma/seeds/main.ts` — phase 8 invoca `seedDietPlans`
- `code/lib/audit/logger.ts` — `DIET_PLAN_APPLIED`
- `code/components/nutrition/MealForm.tsx` — `CaloriesAdjustmentBanner` arriba del AI hub
- `code/components/nutrition/progress/NutritionProgressDashboard.tsx` — `LifeScoreCard` arriba
- `code/app/dashboard/nutrition/page.tsx` — links a /score y /plans

## Verificación

- [x] `npx prisma migrate status` limpio
- [x] `npx tsc --noEmit` pasa
- [x] `npm run lint` pasa (cero errores)
- [x] `npm run build` compila (34s)
- [x] Seed corrió desde host: 7 diet plan templates en DB
- [x] Heurística RED de food-rating sigue funcionando (regresión D2)
- [x] `applyDietPlan(userId, "KETO")` con calorías base 2000 produce `{ calories: 2000, protein: 125, carbs: 25, fats: 156 }` (25% prot / 5% carbs / 70% fats correctamente convertido)
- [x] `getDailyCaloriesAdjustment` con un workout de 400 kcal devuelve `{ adjustment: 400, workoutCount: 1, hasData: true }`
- [x] Workout sin `caloriesBurned` no rompe la suma (devuelve 0 conservadoramente)

## Decisiones / trade-offs

### 1. Score live para semana actual, persistido para semanas pasadas

`computeWeeklyScore(userId, weekStart)` decide automáticamente si guardar la fila
en `LifeScore` según si la semana es la actual o no. La razón: la semana en curso
sigue creciendo (más comidas, más workouts) y persistir cada cambio es ruido. El
endpoint GET ahora siempre recomputa la actual y materializa pasadas. `getLifeScoreHistory`
hace backfill llamando `computeWeeklyScore` por cada semana — al ser idempotente
con `upsert`, llamarlo varias veces no duplica filas.

### 2. Macro adherence con fallback a goal previo

Días sin `NutritionGoal` explícito heredan el último goal previo a la semana
(`priorGoal`). Esto evita penalizar al usuario con score 0 en días donde no creó
goal explícito pero el plan/configuración estaba vigente desde antes.

### 3. `applyDietPlan` preserva calorías existentes

Si el usuario ya tenía un goal con 2200 kcal y aplica KETO, mantenemos 2200 kcal
y solo cambiamos los porcentajes. Si no tenía goal, usamos el `dailyCalories` del
template (2000 normalmente). Esto respeta el trabajo previo del usuario en ajustar
sus calorías personalizadas.

### 4. Fitness-sync usa solo `caloriesBurned` registrado, no estimaciones

Workouts donde el usuario no registró calorías quemadas se ignoran (no estimamos
desde duración + tipo). Razón: ya tenemos `Workout.caloriesBurned` como campo
canonical; estimar abre debate sobre fórmula y crea drift entre lo que ve el
usuario en gym vs nutrición. Cuando el módulo gym exponga un estimador
calibrado (ej. desde HR + duración), se inyecta aquí sin cambiar el contrato.

### 5. NutritionGoal no se modificó (`@unique` sobre `date` solo)

Detecté que el modelo `NutritionGoal` tiene un `@unique` sobre `date` solamente
(sin `userId`), lo que técnicamente impide que dos usuarios tengan goal el mismo
día. Es un bug pre-existente fuera del scope de D3. Para no abrir un cambio
disruptivo lo trabajé alrededor: `applyDietPlan` usa `findFirst({ userId, date })`
en lugar de `upsert`. Issue para tracking en próximo PR.

### 6. CaloriesAdjustmentBanner es client-side fetch

El banner del MealForm hace su propio fetch a `/api/nutrition/goals/today`
en vez de pasar props desde un Server Component. Razón: MealForm ya es Client
y modificar su árbol para inyectar datos desde el padre requiere refactor de
3 páginas. El fetch es ligero y se cachea en el browser por sesión.

## Próximos pasos

### Bloqueos liberados / próxima fase
- **Track D cerrado** (3/3 fases). El módulo Nutrición ahora tiene paridad
  con Lifesum en todas las dimensiones críticas: meals + macros + agua +
  composición + rating + AI logging + life score + meal plans + fitness sync.
- **Restantes en el plan:** B1 (Notifications genérico) y B2 (Cron multi-módulo),
  ambos independientes y se pueden trabajar en paralelo.

### Issues técnicos detectados (fuera de scope)
- `NutritionGoal.date @unique` debería ser `@@unique([userId, date])`. Si dos
  usuarios crean goal el mismo día se rompe. Tracking aparte.
- El estimador de calorías del módulo gym (ausente) limita el valor del fitness-sync
  para usuarios que no registran kcal manualmente. Considerar Karvonen-based estimate.
