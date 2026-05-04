# Fix: Unidades de peso/moneda no respetadas en UI

**Fecha:** 2026-04-25
**Branch:** `feature/mobile-backend-sync`
**Reportado por:** usuario (gym → "última vez" y "record" mostraban siempre `kg` aunque guardara en `lbs`)

## Problema

El usuario podía seleccionar `kg` o `lbs` por ejercicio (`Exercise.weightUnit` se guarda en DB), pero la UI hardcodeaba `kg` en varios componentes y, al editar un workout existente, el selector se reseteaba a `kg` aunque en la DB estuviera `lbs` — daba la impresión de que la selección no se guardaba.

DB confirma 123 ejercicios en `lbs` y 27 en `kg` para el usuario activo.

## Bugs encontrados

### 1. "Última vez" hardcodeaba `kg`
- `components/workouts/ExerciseHistory.tsx:148` — mostraba `${weight}kg`.
- `lib/workouts/history.ts` — `getLastExercisePerformance()` no devolvía `weightUnit`.
- `app/api/exercises/[exerciseTypeId]/last/route.ts` — no propagaba `weightUnit`.

### 2. PR ("Record") mostraba kg pero con valor convertido
- `lib/workouts/progress.ts` — `getPersonalRecords()` normalizaba a kg para comparar y devolvía el valor convertido, perdiendo la unidad original del usuario.
- `components/workouts/ExerciseHistory.tsx:180` — hardcodeaba `kg`.

### 3. Edición de workout reseteaba unidad a `kg`
- `app/dashboard/workouts/[id]/edit/page.tsx:71-79` — el mapeo de exercises a `WorkoutForm` omitía `weightUnit` → al editar siempre arrancaba en `kg` aunque DB tuviera `lbs`.
- **Síntoma reportado por el usuario**: "al cambiar a lbs y guardar, no se guarda" (sí se guardaba, pero al volver a editar reseteaba el selector).

### 4. Lista de workouts hardcodeaba `kg`
- `components/workouts/WorkoutList.tsx:187` — `${exercise.weight}kg`.

### 5. PersonalRecordsCard hardcodeaba `kg`
- `components/workouts/progress/PersonalRecordsCard.tsx:54`.
- `app/api/exercises/progress/route.ts` — no propagaba `maxWeightUnit`.

### 6. Analytics charts sumaban lbs+kg sin convertir
- `lib/analytics/queries.ts` (`getGymVolumeTrends`, `getGymMuscleDistribution`) — calculaban volumen mezclando lbs y kg sin normalizar, mientras los charts (`GymVolumeChart`, `GymMuscleDistributionChart`) etiquetaban "kg".

### 7. Lista de transacciones no mostraba moneda
- `components/finance/TransactionList.tsx:144` — mostraba `$amount` sin `MXN`/`USD`.

## Solución aplicada

Política adoptada:
- **Valor mostrado**: en la unidad/moneda original que el usuario logueó.
- **Comparaciones de PR/volumen entre ejercicios mezclados**: normalizar a kg internamente para que `225 lbs > 100 kg` siga siendo verdad, pero mostrar el valor original con su unidad.
- **Charts agregados**: normalizar a kg para que la suma sea consistente con la etiqueta.

Cambios:

| Archivo | Cambio |
|---|---|
| `lib/workouts/history.ts` | Devuelve `weightUnit` |
| `lib/workouts/progress.ts` | Compara en kg, devuelve `value`/`unit` originales |
| `app/api/exercises/[exerciseTypeId]/last/route.ts` | Propaga `weightUnit` y `maxWeightUnit` |
| `app/api/exercises/progress/route.ts` | Propaga `maxWeightUnit` |
| `app/dashboard/workouts/[id]/edit/page.tsx` | Pasa `weightUnit` al form |
| `components/workouts/ExerciseHistory.tsx` | Usa unidad del API; comparaciones en kg vía helper `toKg`; recibe `currentWeightUnit` |
| `components/workouts/CollapsibleExerciseCard.tsx` | Pasa `currentWeightUnit` al historial |
| `components/workouts/WorkoutList.tsx` | Tipo + display con `weightUnit` |
| `components/workouts/progress/PersonalRecordsCard.tsx` | Display con `maxWeightUnit` |
| `lib/analytics/queries.ts` | Helper `toKg`; agregaciones normalizadas |
| `components/finance/TransactionList.tsx` | Display incluye `currency` por transacción |

## Verificación

- `npx tsc --noEmit`: OK
- `npm run lint`: OK
- `npm run build`: OK
- Smoke test directo contra DB con `getLastExercisePerformance` y `getPersonalRecords` para un ejercicio real en `lbs`:
  - `lastWorkout.weightUnit` propagado ✓
  - `personalRecord.maxWeight.unit = "lbs"` (preservada) ✓
  - `personalRecord.maxVolume` convertido a kg para comparación justa ✓

## Fuera de scope (no tocado)

- **Cardio (Swimming/Running/Cycling)**: hardcodean `distanceUnit` (m/km) pero **no ofrecen selector UI** → no es "selección no respetada".
- **Módulo fiscal SAT**: usa MXN siempre por diseño (declaración SAT México).
- **Totales en `TransactionList`** (Ingresos/Gastos/Balance): suma USD+MXN sin diferenciar — requiere decisión de diseño (separar por moneda vs convertir con TC).
- **`WorkoutForm` `setDetails`**: `edit/page.tsx` no carga `exerciseSets` — bug separado.
