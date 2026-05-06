# Fase C3 — Activity Heatmap + Streaks + Workout Calendar

**Fecha:** 2026-05-06
**Branch:** `feature/gym-c3-heatmap-streaks-calendar`
**Track:** Gym (inspiración Strava — gamificación visible)

## Resumen

Vista de calendario para entrenamiento: heatmap anual estilo GitHub contribution graph (intensidad por volumen total del día), calendario mensual con badges por tipo (gym/run/swim/cycle), y card de racha activa "🔥 N días seguidos" con récord histórico. Todo se actualiza automáticamente: cada CRUD de workout (gym o cardio) dispara `recomputeStreak` para mantener el contador en O(1) lectura.

## Cambios de schema

Migration `20260506222956_add_workout_streaks`:

- Nuevo modelo `WorkoutStreak` con `userId @unique`, `currentStreak`, `longestStreak`, `lastWorkoutDate?`, `updatedAt`
- Cascade delete desde `User`
- Una sola fila por usuario (denormalizada para evitar scan en cada render)

## Archivos creados

- `code/lib/workouts/streaks.ts` — `recomputeStreak` idempotente + `getDailyActivity(from, to)` + `volumeIntensity` (5 buckets)
- `code/components/workouts/calendar/WorkoutHeatmap.tsx` — grid 53×7 con tooltip por día, leyenda, ring para "hoy", future days con opacity-30
- `code/components/workouts/calendar/WorkoutCalendar.tsx` — vista mensual con dots de color por tipo de workout y panel de detalle del día seleccionado
- `code/components/workouts/calendar/StreakCard.tsx` — server component con flame icon (naranja si activa, gris si 0)
- `code/app/dashboard/workouts/calendar/page.tsx` — agrupa StreakCard + Heatmap + Calendar mensual
- `code/prisma/migrations/20260506222956_add_workout_streaks/migration.sql`

## Archivos modificados

- `code/prisma/schema.prisma` — relación `User.workoutStreak` + modelo nuevo
- `code/app/dashboard/workouts/actions.ts` — `recomputeStreak(user.id)` en createWorkout, updateWorkout, deleteWorkout, createCardioWorkout, updateCardioWorkout
- `code/app/dashboard/workouts/page.tsx` — render de `<StreakCard />` en general mode + botón "Calendario" en header
- `code/components/workouts/WorkoutModeTabs.tsx` — tab "Calendario" añadido, detecta path `/workouts/calendar` para highlight

## Verificación

- [x] 12 días consecutivos terminando hoy → `streak = { current: 12, longest: 12 }` (REPL)
- [x] Plan test: 12 workouts días 1-12, borrar día 7 → `{ current: 5, longest: 6 }` (REPL match exacto)
- [x] Streak con gap >1 día desde último workout → `current = 0` (REPL)
- [x] Streak vacío (0 workouts) → `{ current: 0, longest: 0 }` (REPL)
- [x] `volumeIntensity(0) = 0`, `(1000) = 1`, `(5000) = 3`, `(7000) = 4` → 5 buckets distintos
- [x] `npm run build`, `npm run lint`, `npx tsc --noEmit` en verde
- [ ] Verificación end-to-end en navegador (golden path: crear workout → ver streak +1 en home, abrir `/dashboard/workouts/calendar` → ver punto en heatmap del día) **queda pendiente al usuario**

## Decisiones / trade-offs

- **`recomputeStreak` idempotente vs incremental:** rebuild full O(n_workouts). Para usuarios con cientos de workouts es ~5 ms en local. Más simple y robusto que un diff incremental que puede divergir si se borra un workout viejo.
- **UTC day boundary para streaks:** todas las comparaciones de día usan `dayStart` en UTC. Trade-off: un usuario en GMT-7 que entrene a las 11pm local, técnicamente cuenta para el día UTC siguiente. Solución futura: pasar el timezone del Profile. Por ahora UTC es predictible y los tests no son DST-flakey.
- **Heatmap bucketing:** 5 niveles `0/<1500/<3500/<6000/≥6000 kg` para gym volume. Valores ad-hoc — calibrados para que un usuario "normal" tenga distribución visible en los 5 colores. Si el primer test con datos reales muestra que casi todos caen en 1-2, recalibramos.
- **Cardio en heatmap:** sin volumen-equivalente, los días sólo-cardio se pintan con intensidad 1 (color más claro). El plan no especificó qué hacer con cardio; esta decisión hace visible la actividad cardio sin inflar la intensidad.
- **Calendar reutiliza patrón de FamilyCalendar:** mismo grid 7-col + date-fns helpers (`startOfWeek` con `weekStartsOn:1`, `eachDayOfInterval`). No se forkeó `FamilyCalendar.tsx` (sería un import circular conceptual y modela eventos, no workouts) — se replicó la estructura.
- **`WorkoutModeTabs` ahora detecta path:** la tab "Calendario" navega a `/workouts/calendar` (no a `?mode=calendar`). El componente usa `usePathname` para resolver qué tab está activa.
- **Migración aplicada vía SQL directo + `prisma migrate resolve`:** la DB local tenía drift por C2 aplicada localmente pero C2 aún no está en main. Para no contaminar este branch con C2's migration, escribí la SQL de C3 a mano, la apliqué vía `psql` dentro del container, y registré la migración con `prisma migrate resolve --applied`. Producción no tiene drift; `migrate deploy` aplicará limpio.

## Próximos pasos

C3 desbloquea **C4** (Achievements / Badges + Live Record Mode) — depende de C1 ✅ + C3 ✅, ahora puede arrancar.

Otras fases sin dependencias:
- **D1** Water Tracker + Body Measurements
- **D2** Food rating + AI photo logging
- **B1** Notifications genérico (prerequisito de B2)
