# Fase C1 — 1RM estimado + advanced PRs

**Fecha:** 2026-05-05
**Branch:** `feature/gym-c1-one-rm-advanced-prs`
**Track:** Gym (inspiración Strava)

## Resumen

Cálculo automático de 1RM (Epley/Brzycki/Lombardi) por ejercicio cada vez que se guarda/actualiza un workout. Historial persistido en `OneRmRecord`, denormalización en `Exercise.estimatedOneRm` para charts rápidos, integración visible en `PersonalRecordsCard`, nuevo `OneRmChart` (evolución 12 meses) y `OneRmLeaderboard` (top progreso %), y métrica "1RM" añadida al toggle del chart de progreso.

## Cambios de schema

Migration `20260505195228_add_workout_one_rm`:

- `Exercise.estimatedOneRm Float?` (mapeado a columna `estimated_one_rm`) — cache denormalizado del mejor 1RM estimado de la entrada
- Nuevo modelo `OneRmRecord` con campos `id`, `userId`, `exerciseTypeId`, `value` (kg), `formula` (`EPLEY|BRZYCKI|LOMBARDI`), `achievedAt`, `sourceExerciseId?` (FK con `onDelete: SetNull`), `createdAt`
- Relaciones añadidas a `User.oneRmRecords`, `CatalogItem.oneRmRecords`, `Exercise.oneRmRecords`
- Index `@@index([userId, exerciseTypeId, achievedAt])`
- Tabla mapeada como `one_rm_records`

## Archivos creados

- `code/lib/workouts/one-rm.ts` — fórmulas + `bestEstimate(sets[])` con auto-selección de fórmula por rep range (Brzycki ≤10, Epley para alto rep)
- `code/lib/workouts/prs.ts` — `detectAndRecordPRs` (server-side), `getOneRmHistory`, `getOneRmLeaderboard`
- `code/components/workouts/progress/OneRmChart.tsx` — LineChart con cutoff de 12 meses, modo single/multi-exercise
- `code/components/workouts/progress/OneRmLeaderboard.tsx` — top N ejercicios por % incremento
- `code/app/api/exercises/one-rm/route.ts` — GET con `mode=history|leaderboard`, requireAuth + aislamiento por userId
- `code/prisma/migrations/20260505195228_add_workout_one_rm/migration.sql`

## Archivos modificados

- `code/prisma/schema.prisma` — Exercise.estimatedOneRm + OneRmRecord + relaciones en User, CatalogItem, Exercise
- `code/app/dashboard/workouts/actions.ts` — llama `detectAndRecordPRs` después de `createWorkout` y `updateWorkout`. Audit metadata incluye `newPrs` count.
- `code/lib/workouts/progress.ts` — `getProgressTrendFiltered` retorna `oneRm` desde `Exercise.estimatedOneRm`
- `code/app/api/exercises/progress/route.ts` — incluye `oneRm` en data points y `personalRecords.oneRm/oneRmFormula/oneRmDate`
- `code/components/workouts/progress/PersonalRecordsCard.tsx` — tile "1RM estimado" (esmeralda) con fórmula y fecha
- `code/components/workouts/progress/ExerciseProgressChart.tsx` — métrica "oneRm" soportada vía `pickValue`
- `code/components/workouts/progress/ProgressFilters.tsx` — botón toggle "1RM" en METRICS
- `code/components/workouts/progress/ExerciseProgressDashboard.tsx` — render de `OneRmChart` y `OneRmLeaderboard`

## Verificación

- [x] Set 100 kg × 8 reps → Epley = 100 × (1 + 8/30) = **126.67 kg** (verificado vía REPL)
- [x] Brzycki 100×8 = 124.14 kg, Lombardi 100×8 = 123.11 kg (cross-check)
- [x] `detectAndRecordPRs` solo crea fila si `value > priorBest.value` (estricto, evita duplicados al editar workouts)
- [x] `OneRmChart` filtra registros con cutoff `now - monthsBack` (12 por defecto)
- [x] `npm run build` pasa
- [x] `npm run lint` pasa (0 errors)
- [x] `npx tsc --noEmit` pasa (0 errors)
- [ ] Verificación end-to-end en navegador (golden path: crear workout 100×8 → entrar a /dashboard/workouts/progress, seleccionar ejercicio, ver tile 1RM y chart) **queda pendiente al usuario** — no se puede ejercitar UI desde CLI

## Decisiones / trade-offs

- **`Exercise.estimatedOneRm` vs computar on-the-fly:** denormalizamos porque el chart de progreso ya consulta `Exercise` rows y filtros pesados; esto evita N llamadas a `bestEstimate` en cada render.
- **Auto-selección de fórmula:** Brzycki para 2–10 reps (más preciso en bajo rep), Epley para 11+ (Brzycki se inflaría). El usuario verá la fórmula usada en el tile del PR.
- **Recálculo en `updateWorkout`:** las exercises se recrean (deleteMany + create) en la transacción existente, así que el `detectAndRecordPRs` corre sobre los IDs nuevos. No "deshacemos" PRs antiguos al editar — quedan en la historia (decisión: PRs son inmutables salvo borrado de workout).
- **Cardio workouts no entran a PR detection:** solo `createWorkout`/`updateWorkout` (GYM). Cardio no tiene `weight/reps` en el sentido que aplique a 1RM.
- **`prs.ts` exporta `detectAndRecordPRs` (plural)** en vez de `detectAndRecordPR` del plan: la realidad del action es procesar todas las exercises del workout en un sólo paso, no set-por-set. La API es más eficiente y también se documenta en el plan.

## Próximos pasos

C1 desbloquea **C4** (Achievements + Live Record Mode), que reusa `OneRmRecord` para detectar logros tipo "primer 1RM > 100 kg" o "+10% en 30 días".

Otras fases sin dependencia de C1 que pueden avanzar en paralelo:
- **C2** Splits + HR Zones + GPS routes (cardio enrichment)
- **C3** Activity Heatmap + Streaks
- **D1** Water Tracker + Body Measurements
- **D2** Food rating + AI photo logging
- **B1** Notifications genérico (después es prerequisito de B2)
