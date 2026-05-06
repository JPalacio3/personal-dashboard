# Fase C4 — Achievements / Badges + Live Record Mode

**Fecha:** 2026-05-06
**Branch:** feature/gym-c4-achievements-badges-live-record
**Track:** Gym / cross-module (gamification)

## Resumen

Sistema de logros multi-módulo con catálogo de 36 achievements iniciales (gym, cardio, racha, nutrición, familia, general), engine de evaluación reutilizable disparado desde server actions, y modo "Live Record" full-screen con timer global, set counter táctil, rest timer con beep (Web Audio API) y persistencia atómica al finalizar.

## Cambios de schema

Migration `20260506230215_add_achievements`:

- **Enum** `AchievementCategory` (10 valores: GYM_VOLUME, GYM_STREAK, GYM_PR, CARDIO_DISTANCE, CARDIO_PACE, NUTRITION_STREAK, NUTRITION_GOAL_HIT, FINANCE_BUDGET_HIT, FAMILY_EVENT_HOST, GENERAL).
- **Modelo** `Achievement` — catálogo (id, code unique, name, description, category, icon, threshold Json, sortOrder, isActive).
- **Modelo** `UserAchievement` — link user-logro con `progress (0..1)`, `unlockedAt`, `metadata Json?`, `notified Boolean` (true después del toast). Unique compuesto en `(userId, achievementId)`, indices en `(userId, notified)` y `(userId, unlockedAt)`.
- Relación inversa `User.userAchievements`.

## Archivos creados

**Engine**
- `lib/achievements/types.ts` — discriminated union `Threshold` (12 kinds) + `EvaluationResult` + `UnlockedAchievement` + `AchievementTrigger`.
- `lib/achievements/evaluators.ts` — 12 evaluadores que mapean cada `kind` a una query Prisma cheap. Incluye conversión metros↔km, lookup de catálogo por slug + ownership.
- `lib/achievements/engine.ts` — `evaluateAchievements(userId, trigger)` filtra candidatos por categoría relevante al trigger, ejecuta evaluators, persiste unlocks/progreso en `UserAchievement`. Expone también `consumePendingUnlocks` para el polling cliente.
- `lib/achievements/triggers.ts` — wrappers por módulo (`onWorkoutCreated`, `onCardioCreated`, `onMealCreated`, `onTransactionCreated`, `onEventCreated`, `onManualEvaluation`) que centralizan audit log + manejo de errores.

**UI Achievements**
- `components/achievements/AchievementToastProvider.tsx` — Context client que mantiene cola de toasts; expone `notify()` para llamada inmediata desde forms y polea `/api/achievements/pending` cada 60s + on focus para casos asíncronos.
- `components/achievements/UnlockToast.tsx` — toast animado (gradiente ambar→rose, fade-in/up).
- `components/achievements/AchievementCard.tsx` — card individual con estado bloqueado (grayscale + barra de progreso) / desbloqueado (gradiente ambar + fecha).
- `components/achievements/AchievementGrid.tsx` — grid con tabs por categoría + contador.
- `app/api/achievements/pending/route.ts` — GET autenticado que consume unlocks pendientes y los marca como notified.
- `app/dashboard/achievements/page.tsx` — página global con `onManualEvaluation` on visit para refrescar progreso.

**Live Record Mode**
- `app/dashboard/workouts/record/page.tsx` — Server Component que precarga ejercicios del catálogo (`exercise_category`, level≥1).
- `components/workouts/record/LiveRecordRoot.tsx` — orquestador cliente con dos fases (setup / recording), gestión de sets, beforeunload guard.
- `components/workouts/record/LiveTimer.tsx` — timer global cuenta-arriba 1s tick.
- `components/workouts/record/SetCounter.tsx` — counter táctil con botones grandes +/−.
- `components/workouts/record/RestTimer.tsx` — countdown 90s con barra de progreso + beep Web Audio API. Keyed remount por epoch para reset limpio.
- `components/workouts/record/RecordHeader.tsx` — header con timer global, toggle audio, botones Cancelar/Finalizar.
- `app/dashboard/workouts/record/actions.ts` — `finishLiveWorkout` valida con Zod, crea Workout + Exercises + ExerciseSets en transaction, ejecuta detectAndRecordPRs, recomputeStreak, audit log y achievement evaluation.

**Seed**
- `prisma/seeds/achievements.ts` — 36 logros iniciales con upsert idempotente por code.
- `prisma/seeds/run-achievements.ts` — runner aislado que evita el problema preexistente del orquestador (deleteMany falla con FK violations en DBs con datos).

## Archivos modificados

- `prisma/schema.prisma` — modelos + relación.
- `lib/audit/logger.ts` — añadidas `ACHIEVEMENT_UNLOCKED`, `WORKOUT_LIVE_STARTED`, `WORKOUT_LIVE_FINISHED`.
- `prisma/seeds/main.ts` — Phase 7 con seedAchievements.
- `lib/navigation.ts` — entrada "Logros" con `TrophyIcon`.
- `components/dashboard/DashboardShell.tsx` — envuelve children en `AchievementToastProvider`.
- `app/dashboard/workouts/page.tsx` — botón "▶︎ Empezar entrenamiento" → `/record`.
- `app/dashboard/workouts/actions.ts` — `createWorkout` / `updateWorkout` / `createCardioWorkout` / `updateCardioWorkout` retornan `unlockedAchievements`.
- `app/dashboard/nutrition/actions.ts` — `createMeal` retorna `unlockedAchievements`.

## Verificación

- [x] Migration aplicada limpio (`prisma migrate status` → 28/28).
- [x] Seed corre y crea 36 achievements en DB.
- [x] `npm run build` → Compiled successfully en 42s.
- [x] `npm run lint` → 0 errores.
- [x] `npx tsc --noEmit` → 0 errores.
- [ ] Verificación end-to-end UI (queda al usuario): crear workout → ver toast "Primer entrenamiento", live record con 3 sets → guarda con timestamps reales, beep al finalizar rest, /achievements muestra grid con bloqueados/desbloqueados + progreso.

## Decisiones / trade-offs

- **Toast system**: optado por Provider + Context propio en lugar de instalar `sonner`. El plan exige documentar trade-offs para nuevas libs; un Provider + `<UnlockToast>` ad-hoc cubre el caso (tipos ricos del achievement, animación con Tailwind) sin añadir dependencias.
- **Polling para unlocks asíncronos**: Provider polea `/api/achievements/pending` cada 60s + on `window focus`. Es necesario para cuando B2 (cron) implemente unlocks fuera del request lifecycle, y como fallback si una server action retorna pero el cliente navega antes de procesar el array.
- **`notified` flag en UserAchievement**: alternativa a usar la tabla `Notification` (que no tiene `metadata` ni link a `Achievement`). Una sola tabla mantiene el contrato simple; cuando llegue B1 podemos crear `Notification` paralela.
- **Threshold como JSON discriminado**: permite añadir nuevos achievements en el seed sin cambiar el schema, y nuevos tipos de evaluadores requieren solo añadir un case al `runEvaluator`. El cast a `Prisma.InputJsonValue` se hace en el seed para satisfacer el strict typing de Prisma.
- **Live Record retorna sets agregados + per-set detail**: un `Exercise` row guarda `sets/reps/weight` (heaviest/avg) para agregaciones rápidas, y `ExerciseSet[]` guarda el detalle real de cada set (reps + weight individuales) para PRs precisos. Mismo patrón que el form normal.
- **Catálogo de ejercicios**: se descubrió inconsistencia preexistente entre `exercise_type` (en `run-seeds.js`) y `exercise_category` (en `lib/catalog/types.ts` + `templates-public.ts`). Adoptado `exercise_category` que es lo que el código tipado declara. Si en producción hay rows con `exercise_type`, los achievements de PR (`BENCH_60KG`, etc.) pueden no encontrar el slug — el evaluador retorna `progress=0` en ese caso (degradación graceful).
- **Seed orquestador broken**: el seed completo falla con FK violations al borrar catalog items con transactions referenciándolos. Creado `run-achievements.ts` que solo siembra el catálogo de logros (no toca otras tablas). Issue preexistente, no introducido por C4.

## Próximos pasos

C4 cierra el track Gym del plan multi-módulo (C1+C2+C3+C4 completos). Las próximas fases recomendadas:

- **B1 — Sistema de notificaciones genérico** (Track Notifications): habilita surfacing de unlocks en `NotificationCenter` con `module='ACHIEVEMENT'` (mencionado en C4 pero pospuesto a B1).
- **D1 — Water Tracker + Body Measurements** (Track Nutrition): foundation independiente.
- **D2 — Food Rating + AI Photo Logging**: alto impacto, requiere n8n.

## Estado del plan

C4 cierra **9/14 fases**. Restantes: B1, B2, D1, D2, D3.
