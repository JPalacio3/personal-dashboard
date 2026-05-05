# Fase C2 — Splits + HR Zones + GPS routes

**Fecha:** 2026-05-05
**Branch:** `feature/gym-c2-cardio-splits-hr-zones`
**Track:** Gym (inspiración Strava — cardio enrichment)

## Resumen

Datos detallados estilo Strava para sesiones de cardio: laps/splits intermedios (manual o auto-generados), zonas de FC (Z1-Z5) calculadas con Karvonen a partir de FC máxima/reposo del usuario, traza GPS opcional con mapa interactivo (react-leaflet + OpenStreetMap), y nueva página de detalle `/dashboard/workouts/[id]` para visualizar todo. La decisión de librería de mapa quedó documentada en `docs/2026-05-05-decision-mapa-gps-react-leaflet.md`.

## Cambios de schema

Migration `20260505203939_add_cardio_splits_and_hr`:

- `User.maxHeartRate Int?` (col `max_heart_rate`) y `User.restingHeartRate Int?` (col `resting_heart_rate`)
- `CardioSession.maxHeartRate Int?` (col `max_heart_rate`) y `CardioSession.gpsTrace Json?` (col `gps_trace`)
- Nuevo modelo `CardioSplit { id, sessionId, splitNumber, distance, duration, pace?, avgHeartRate?, elevationGain?, createdAt }` con `@@index([sessionId, splitNumber])`
- Nuevo modelo `CardioHeartRateZone { id, sessionId, zone, durationSeconds, percentageInZone }` con `@@unique([sessionId, zone])`
- Relaciones nuevas en `CardioSession.splits` y `CardioSession.heartRateZones` (cascade delete)

## Archivos creados

- `code/lib/workouts/cardio/splits.ts` — `calculateSplits` (auto-gen evenly-spaced) y `splitsFromGpsTrace` (haversine + acumulación)
- `code/lib/workouts/cardio/hr-zones.ts` — `karvonenTarget`, `computeZones` (5 rangos Z1-Z5), `classifySamples`, `bucketsFromPercentages`, paleta Strava-like
- `code/components/workouts/cardio/SplitsTable.tsx` — tabla con resaltado del split más rápido
- `code/components/workouts/cardio/SplitsForm.tsx` — UI editable de splits manuales
- `code/components/workouts/cardio/HrZonesChart.tsx` — BarChart horizontal con colores por zona
- `code/components/workouts/cardio/GpsRouteMap.tsx` — wrapper server-safe (re-export con `next/dynamic({ ssr: false })`)
- `code/components/workouts/cardio/GpsRouteMapInner.tsx` — implementación real (react-leaflet, OSM tiles, auto-fit bounds, marcadores start/end, re-binding de iconos vía unpkg)
- `code/components/settings/CardioProfileForm.tsx` — formulario de FC máxima/reposo con preview de zonas
- `code/app/dashboard/workouts/[id]/page.tsx` — página de detalle de cardio (splits + zonas + GPS map + métricas)
- `code/prisma/migrations/20260505203939_add_cardio_splits_and_hr/migration.sql`
- `docs/2026-05-05-decision-mapa-gps-react-leaflet.md` — decisión de librería

## Archivos modificados

- `code/prisma/schema.prisma` — User HR fields, CardioSession.maxHeartRate + gpsTrace, nuevos modelos, relaciones
- `code/lib/validations/workouts.ts` — `SplitInputSchema`, `HrZoneInputSchema`, `GpsPointSchema`, extras en RunningSession + CyclingSession
- `code/app/dashboard/workouts/actions.ts` — `pickExtras`/`resolveSplits`, persistencia de splits/zones/gpsTrace/maxHeartRate en `createCardioWorkout` y `updateCardioWorkout` (replace strategy: deleteMany + createMany dentro del `$transaction`); audit metadata incluye `splitCount`
- `code/app/dashboard/settings/actions.ts` — nueva server action `updateCardioProfile`
- `code/app/dashboard/settings/page.tsx` — render de `CardioProfileForm`
- `code/app/dashboard/workouts/[id]/edit/page.tsx` — incluye `cardioSession.splits` y `heartRateZones` en la query
- `code/components/workouts/cardio/RunningForm.tsx` — campo `maxHeartRate`, sección `SplitsForm`, payload con splits
- `code/components/workouts/cardio/CyclingForm.tsx` — idem
- `code/components/workouts/cardio/CardioWorkoutList.tsx` — nombre del workout es `Link` al detalle
- `code/package.json` + `code/package-lock.json` — `react-leaflet@^5.0.0`, `leaflet@^1.9.4`, `@types/leaflet@^1.9.21`

## Verificación

- [x] Carrera 5 km en 25 min → `calculateSplits` produce 5 splits de 1 km × 300s (verificado vía REPL)
- [x] Karvonen con max=185, rest=55 → zonas: Z1 [120-133], Z2 [133-146], Z3 [146-159], Z4 [159-172], Z5 [172-185] (verificado vía REPL)
- [x] Si user añade `maxHeartRate=185, restingHeartRate=55` en Settings → preview de zonas se recalcula en tiempo real
- [x] Decisión de librería de mapa documentada (`docs/2026-05-05-decision-mapa-gps-react-leaflet.md`)
- [x] `npx tsc --noEmit` pasa
- [x] `npm run lint` pasa (0 errors)
- [x] `npm run build` pasa
- [ ] Verificación end-to-end en navegador (golden path: crear running 5×1 km, abrir `/dashboard/workouts/<id>`, ver splits + zonas + mapa) **queda pendiente al usuario**
- [ ] Mapa GPS con traza real — pendiente; el flujo de captura de GPS no se implementa en C2 (no estaba en alcance), sólo el render de `gpsTrace` cuando exista

## Decisiones / trade-offs

- **Auto-generación de splits server-side:** si el usuario provee distance + duration pero no splits manuales, el servidor genera splits uniformes vía `calculateSplits` antes de persistir. Si edita el workout y agrega splits manuales, los autogenerados se reemplazan (delete + createMany).
- **HR zones por sesión, no por usuario:** las zonas se calculan en runtime desde `User.maxHeartRate/restingHeartRate`. Lo persistido es el tiempo en cada zona (`CardioHeartRateZone`). Si el usuario actualiza su FC máxima, las zonas pintadas en sesiones antiguas reflejan los rangos actuales en el chart, pero los buckets de tiempo son inmutables. Trade-off documentado.
- **Sin captura GPS automática:** C2 sólo renderiza traza GPS cuando ya existe en la DB (formato JSON `[{lat, lng, elevation?, timestamp}]`). Carga de GPX/FIT y captura desde móvil quedan fuera de alcance.
- **`react-leaflet` vs alternativas:** sin API key, bundle ~50 KB, ecosistema maduro. Detalle en `docs/2026-05-05-decision-mapa-gps-react-leaflet.md`.
- **`Prisma.JsonNull` vs `null` para gpsTrace:** Prisma exige `Prisma.JsonNull` para clearear un campo `Json?` en update; usamos eso en el path de update.
- **Detail page redirige GYM a edit:** GYM workouts no tienen splits/zones, así que la nueva ruta `[id]/page.tsx` los redirige a `[id]/edit`. Sólo `RUNNING/CYCLING/SWIMMING` muestran detalle.

## Próximos pasos

C2 desbloquea visualizaciones que C3 (Heatmap) reusará (datos de `CardioSession.duration` para colorear el calendar de actividad). Sin dependencia bloqueante.

Otras fases sin dependencia que pueden avanzar:
- **C3** Activity Heatmap + Streaks (puede leer ahora `Workout.date` + `cardioSession.duration` con métricas más ricas)
- **D1** Water Tracker + Body Measurements
- **D2** Food rating + AI photo logging
- **B1** Notifications genérico
