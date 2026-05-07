# Fase D1 — Water Tracker + Body Measurements

**Fecha:** 2026-05-06
**Branch:** feature/nutrition-d1-water-body
**Track:** Nutrition

## Resumen

Hydration tracking diario con presets (250/500/750 ml), histórico semanal y meta configurable. Registro periódico de medidas corporales (peso, body fat, cintura/cadera/pecho/brazo/muslo/cuello, RHR) con chart de tendencia, BMI calculado y línea de meta.

## Cambios de schema

Migration `20260506235402_add_water_and_body_measurements`:

- **`User`** — añadidos `heightCm Float?` y `targetWeightKg Float?` (necesarios para BMI y línea de meta del chart).
- **`WaterIntake`** — un row por dosis (id, userId, date, amountMl, source, createdAt). Indexado en `(userId, date)`. Se agrupa por día via aggregate.
- **`WaterGoal`** — uno por usuario (`@unique userId`), con `dailyGoalMl @default(2000)` y `reminderIntervalHours @default(3)` (campo listo para B2).
- **`BodyMeasurement`** — punto en el tiempo con todos los campos opcionales + soft delete (`deletedAt`). Indexado en `(userId, date)` y `(userId, deletedAt)`.

## Archivos creados

**Lógica**
- `lib/nutrition/water.ts` — `addWaterIntake`, `deleteWaterIntake`, `getDailyTotal`, `getDailyHistory`, `getWeeklyAvg`, `getOrCreateWaterGoal`, `updateWaterGoal`. Uso de `dayStart` UTC para evitar drift.
- `lib/nutrition/body.ts` — `addMeasurement`, `deleteMeasurement` (soft delete), `getLatestMeasurement`, `getMeasurements(limit)`, `getBmi`, `classifyBmi` (4 bandas con colores).
- `lib/validations/water-body.ts` — `WaterIntakeSchema`, `WaterGoalSchema`, `BodyMeasurementSchema` (Zod, rangos sensatos).

**Server actions**
- `app/dashboard/nutrition/water/actions.ts` — `logWaterIntake`, `removeWaterIntake`, `updateGoal` con audit log.
- `app/dashboard/nutrition/body/actions.ts` — `createBodyMeasurement`, `removeBodyMeasurement`, `updateBodyProfile` (heightCm + targetWeightKg en User).

**UI Water**
- `components/nutrition/water/WaterTrackerCard.tsx` — barra de progreso + 3 presets, modo `compact`.
- `components/nutrition/water/WaterHistoryChart.tsx` — BarChart 7 días con reference line de meta.
- `components/nutrition/water/WaterIntakeList.tsx` — lista del día con eliminar.
- `components/nutrition/water/WaterGoalForm.tsx` — meta + intervalo de reminder (250–10000ml, 1–12h).
- `app/dashboard/nutrition/water/page.tsx` — hub completo de hidratación.

**UI Body**
- `components/nutrition/body/BodyMeasurementForm.tsx` — formulario expandible con 9 campos numéricos + notas, prefill con última medición.
- `components/nutrition/body/BodyMeasurementHistoryChart.tsx` — LineChart dual-axis (peso + body fat %) con línea de meta.
- `components/nutrition/body/MeasurementsTimeline.tsx` — historial cronológico con soft-delete.
- `components/nutrition/body/BodyProfileForm.tsx` — set heightCm + targetWeightKg.
- `app/dashboard/nutrition/body/page.tsx` — hub con stats (último peso, BMI con clasificación, body fat), chart y timeline.

## Archivos modificados

- `prisma/schema.prisma` — `User.heightCm`, `User.targetWeightKg`, relaciones water/body, modelos nuevos.
- `lib/audit/logger.ts` — `WATER_INTAKE_CREATED/DELETED`, `WATER_GOAL_UPDATED`, `BODY_MEASUREMENT_CREATED/DELETED`, `USER_PROFILE_UPDATED`.
- `app/dashboard/nutrition/page.tsx` — `WaterTrackerCard` arriba de la lista de comidas, links a /water y /body.

## Verificación

- [x] Migration aplicada limpio (`prisma migrate status` → 29/29).
- [x] `npm run build` → Compiled successfully en 40s.
- [x] `npm run lint` → 0 errores.
- [x] `npx tsc --noEmit` → 0 errores.
- [x] Rutas nuevas registradas: `/dashboard/nutrition/water`, `/dashboard/nutrition/body`.
- [ ] Verificación end-to-end UI (queda al usuario): click "+250ml" 8 veces → 2000ml; BMI calcula `weight / (height/100)²`; chart de peso renderiza.

## Decisiones / trade-offs

- **Per-dose rows en WaterIntake en vez de denormalizado por día**: permite logging de varias dosis con timestamps reales (necesario para reminders en B2 y para que el usuario vea cuándo bebió). Day totals via `aggregate({ _sum })` siguen siendo O(días).
- **Soft delete en BodyMeasurement, hard delete en WaterIntake**: las mediciones son datos históricos serios (chart, BMI), las dosis de agua son ruido. Mantener un log auditable de mediciones es útil aunque el usuario las "elimine" del UI.
- **Height/targetWeight en User en vez de tabla separada**: son metadatos casi-estáticos del usuario. Una tabla `Profile` ya existe pero está reservada a otros datos. Añadir 2 columnas `Float?` en User es trivial y no rompe nada.
- **Sin instalar libs nuevas**: recharts ya está instalado (5+ usos previos), reutilizado para BarChart (water history) y LineChart con dual axis (body trends).
- **Reminder hours guardados pero inactivos**: el campo `reminderIntervalHours` ya está en WaterGoal pero el cron real depende de B2. UI lo deja claro: "(Los reminders se activan cuando el cron de B2 esté listo.)"
- **`endOfDay = startOfDay + 24h` con `lt`** en queries del día: evita off-by-one cuando un row se inserta justo a las 23:59:59.999 — `lte: endOfDay` lo dejaría fuera por la fracción.

## Próximos pasos

D1 desbloquea D3 (Life Score + Plans + Sync). Las siguientes recomendadas según la tabla:

- **B1 — Sistema de notificaciones genérico** — desbloquea reminders de hidratación + surfacing de achievements (cierre de loose end de C4).
- **D2 — Food Rating + AI Photo Logging** — alto impacto, complejidad alta (n8n).

## Estado del plan

D1 cierra **10/14 fases**. Restantes: B1, B2, D2, D3.
