# React 19 lint cleanup — `react-hooks/set-state-in-effect` y `react-hooks/incompatible-library`

**Fecha:** 2026-05-04
**Branch:** chore/fix-set-state-in-effect
**Tipo:** Mantenimiento (sin cambios funcionales)

## Resumen

Resolver los **13 errores** y **7 warnings** que dejó la regla
`react-hooks/set-state-in-effect` (introducida con la actualización a Next 16 +
React 19) y la advertencia del React Compiler `react-hooks/incompatible-library`
(detecta llamadas a APIs no memoizables como `form.watch()` de
react-hook-form). El estado final del repo es **0 errores + 0 warnings** en
`npm run lint`, sin regresiones de tipo o build.

## Estrategias aplicadas

| Patrón anti-React-19 | Reemplazo aplicado |
|---|---|
| `useState(false) + useEffect(() => setMounted(true))` para mount-detect | Hook nuevo `useIsClient()` con `useSyncExternalStore` |
| `useState<HTMLElement \| null>() + useEffect(() => setContainer(getElementById(...)))` para portal containers | Hook nuevo `useRadixPortalContainer()` con `useSyncExternalStore` |
| `useEffect` con `setX(null)/setX([])` síncrono cuando una key falta | Initial state derivado o estado consumido vía `derived = key ? raw : empty` |
| `useEffect → search()` con setState síncrono al inicio del callback | Inline del fetch dentro de un IIFE async; setState ocurre tras el primer `await` |
| `setX(null); setY("")` en effect cuando una prop cambia a vacío | Movido al event handler que cambia esa prop (`handleTypeIdChange`) |
| `useEffect` que dispara `setOpenItems` al detectar errores de submit | Movido a `react-hook-form`'s `handleSubmit(onValid, onInvalid)` callback |
| `form.watch("field")` (función no memoizable) | `useWatch({ control: form.control, name })` o `useWatch({ control })` con destructure |

## Archivos creados

- `code/lib/hooks/useIsClient.ts`
- `code/lib/hooks/useRadixPortalContainer.ts`

## Archivos modificados (19)

### setState-in-effect (13 → 0 errores)

- `app/reset-password/ResetPasswordForm.tsx` — initial state para casos sin token
- `components/catalog/hooks/useComboboxSearch.ts` — derived state para resets en query corta
- `components/finance/TransactionForm.tsx` — reset de typeId en handler, no en effect
- `components/settings/AICredentialsManager.tsx` — fetch inline en useEffect
- `components/templates/MealTemplateManager.tsx` — useEffect inline + remoción de fetchTemplates muerto
- `components/templates/MealTemplateSelector.tsx` — useEffect inline (fetch sin spinner síncrono)
- `components/templates/WorkoutTemplateManager.tsx` — idem
- `components/templates/WorkoutTemplateSelector.tsx` — idem
- `components/ui/dialog.tsx` — `useRadixPortalContainer`
- `components/ui/sheet.tsx` — `useRadixPortalContainer`
- `components/workouts/ExerciseHistory.tsx` — guard early-return sin reset síncrono
- `components/workouts/templates/CardioTemplateSelector.tsx` — useEffect inline
- `components/workouts/templates/GymTemplateForm.tsx` — `useIsClient` + `handleInvalidSubmit` vía react-hook-form
- `components/workouts/templates/WorkoutTemplatePanel.tsx` — useEffect inline guarded por `sheetOpen`

### incompatible-library (7 → 0 warnings)

- `components/nutrition/MealForm.tsx` — `useWatch` para `mealType`
- `components/templates/MealTemplateManager.tsx` — `useWatch` para `foodItems`, `mealType`, `tags`
- `components/templates/WorkoutTemplateManager.tsx` — `useWatch` para `difficulty`, `tags`
- `components/workouts/WorkoutForm.tsx` — `useWatch` para `exercises`
- `components/workouts/cardio/CyclingForm.tsx` — `useWatch({ control })` con destructure
- `components/workouts/cardio/RunningForm.tsx` — idem
- `components/workouts/cardio/SwimmingForm.tsx` — idem

## Decisiones / trade-offs

- **`useSyncExternalStore` en lugar de mount-detect manual.** Es el patrón canónico de React 19 para "snapshot del DOM tras hidratación". Los dos hooks nuevos (`useIsClient`, `useRadixPortalContainer`) encapsulan el patrón para que cualquier componente futuro que necesite "esperar a estar en cliente" no caiga en el anti-patrón.
- **`useWatch` en lugar de `form.watch()`.** Misma reactividad, pero el React Compiler puede memoizar el componente correctamente. Elegimos `useWatch({ control, name })` cuando el componente solo necesita 1-2 campos, y `useWatch({ control })` con destructure cuando necesita ≥3 campos (cardio forms).
- **Un único `eslint-disable` puntual** en `GymTemplateForm.tsx:240` (`react-hooks/refs`). El analizador no puede ver a través de `react-hook-form`'s `handleSubmit(onValid, onInvalid)`, pero el callback `handleInvalidSubmit` solo se invoca durante el evento de submit — nunca durante render. El comentario justifica la excepción.
- **`fetchTemplates` muerto** en los dos managers. La función original solo se llamaba desde el useEffect inicial; los handlers de CRUD (create/update/delete) actualizan `setTemplates(prev => ...)` directamente. Tras inlinear el fetch en el effect, la función quedó sin call sites — eliminada.
- **No se cambió comportamiento.** Todos los refactors son equivalentes a nivel de UX. El único cambio observable: en `useComboboxSearch`, cuando la query es muy corta, los resultados se computan vía derived state en lugar de `setResults([])`, lo cual es ligeramente más eficiente (evita un re-render extra) pero invisible para el usuario.

## Verificación

- [x] `npm run lint` → **0 errores, 0 warnings**
- [x] `npx tsc --noEmit` → verde
- [x] `npm run build` → verde, todas las rutas compilan
- [x] No introduce nuevos archivos con `'use client'` innecesarios
- [x] No introduce dependencias nuevas

## Próximos pasos

- Continuar con la siguiente fase del plan multi-módulo (B1 Notifications, C1 1RM, C3 Heatmap, D1 Water+Body, D2 Food rating+AI — todas sin dependencias bloqueantes).
