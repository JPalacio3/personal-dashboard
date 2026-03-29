# Guia de Implementacion: CRUD de Workout Templates (Gym + Cardio)

**Inicio:** 2026-03-29
**Branch:** `feature/workout-template-crud`
**Estado:** Completado (build + lint + tsc OK)

---

## Fase 1: Schema y Migracion Prisma
> Agregar campo `type` a WorkoutTemplate + nuevo modelo `CardioTemplateTarget`

- [x] Agregar campo `type WorkoutType @default(GYM)` a `WorkoutTemplate`
- [x] Agregar indice `@@index([type])` a `WorkoutTemplate`
- [x] Crear modelo `CardioTemplateTarget` con todos los campos
- [x] Agregar relacion `cardioTarget` en `WorkoutTemplate`
- [x] Ejecutar migration
- [x] `npx prisma generate`
- [x] Verificar que templates existentes siguen funcionando (todos quedan como GYM)

**Archivos:** `code/prisma/schema.prisma`
**Migration:** `20260329231553_add_workout_template_type_and_cardio_target`

---

## Fase 2: Validaciones Zod + Tipos
> Schemas de validacion para templates cardio con metricas objetivo

- [x] Agregar `type` a `WorkoutTemplateSchema`
- [x] Crear `CardioTemplateTargetSchema`
- [x] Crear `CardioWorkoutTemplateSchema` (template + cardioTarget, sin exercises)
- [x] Crear `UpdateCardioWorkoutTemplateSchema`
- [x] Exportar todos los tipos nuevos
- [x] Verificar que schemas existentes de gym siguen compilando

**Archivos:** `code/lib/validations/templates.ts`

---

## Fase 3: Backend — Queries y API Routes
> Actualizar queries y rutas para filtrar por type y manejar cardio targets

- [x] Actualizar `getWorkoutTemplates` — filtro `type` + include `cardioTarget`
- [x] Actualizar `getWorkoutTemplateById` — include `cardioTarget`
- [x] Actualizar `createWorkoutTemplate` — soporte gym y cardio
- [x] Actualizar `updateWorkoutTemplate` — soporte cardio target
- [x] Crear `loadCardioWorkoutTemplate` (integrado en `loadWorkoutTemplate` con bifurcacion por type)
- [x] Actualizar GET route — param `type`
- [x] Actualizar POST route — validacion bifurcada (gym vs cardio)
- [x] Actualizar PUT route — validacion bifurcada
- [x] Actualizar GET load route — formato segun type
- [ ] Probar API manualmente: crear template gym, crear template cardio, listar filtrado por type

**Archivos:** `code/lib/templates/workout-queries.ts`, `code/app/api/templates/workouts/route.ts`, `code/app/api/templates/workouts/[id]/route.ts`, `code/app/api/templates/workouts/[id]/load/route.ts`

---

## Fase 4: Componentes UI — Templates Panel
> Nuevos componentes: panel lateral, cards, formularios gym y cardio

- [x] Crear `TemplateCard.tsx`
- [x] Crear `GymTemplateForm.tsx` con validacion y SmartCombobox
- [x] Crear `CardioTemplateForm.tsx` con campos condicionales por tipo
- [x] Crear `WorkoutTemplatePanel.tsx` con Sheet + listado + CRUD
- [ ] Verificar que Dialog/Sheet se abren/cierran correctamente
- [ ] Verificar ownership: edit/delete solo en templates propios
- [ ] Verificar que crear/editar/eliminar actualizan la lista sin refresh

**Archivos nuevos:** `code/components/workouts/templates/WorkoutTemplatePanel.tsx`, `TemplateCard.tsx`, `GymTemplateForm.tsx`, `CardioTemplateForm.tsx`

---

## Fase 5: Integracion en Pagina de Workouts
> Agregar WorkoutTemplatePanel en cada tab (Gym, Natacion, Correr, Ciclismo)

- [x] Importar `WorkoutTemplatePanel` en `page.tsx`
- [x] Agregar panel en seccion gym con `workoutType="GYM"`
- [x] Agregar panel en seccion cardio con `workoutType={workoutType}`
- [x] Verificar que el panel aparece en las 4 tabs
- [x] Verificar que "general" NO muestra panel de templates

**Archivos:** `code/app/dashboard/workouts/page.tsx`

---

## Fase 6: Integracion "Usar Template" en Formularios Cardio
> CardioTemplateSelector para pre-llenar formularios de natacion, correr y ciclismo

- [x] Crear `CardioTemplateSelector.tsx`
- [x] Integrar en `SwimmingForm.tsx` (solo modo creacion)
- [x] Integrar en `RunningForm.tsx` (solo modo creacion)
- [x] Integrar en `CyclingForm.tsx` (solo modo creacion)
- [ ] Verificar que al seleccionar template se pre-llenan los campos correctos
- [ ] Verificar que en modo edicion NO aparece el selector

**Archivos nuevos:** `code/components/workouts/templates/CardioTemplateSelector.tsx`
**Archivos modificados:** `SwimmingForm.tsx`, `RunningForm.tsx`, `CyclingForm.tsx`

---

## Fase 7: Verificacion Final y Limpieza
> Build, lint, tsc, pruebas manuales E2E, PR

- [x] `npm run build` — sin errores
- [x] `npm run lint` — sin errores (solo warnings de react-hooks/incompatible-library)
- [x] `npx tsc --noEmit` — sin errores de tipos
- [ ] Probar flujo completo gym: crear template -> ver en lista -> editar -> eliminar
- [ ] Probar flujo completo swimming: crear template -> ver en lista -> editar -> eliminar
- [ ] Probar flujo completo running: crear template -> ver en lista -> editar -> eliminar
- [ ] Probar flujo completo cycling: crear template -> ver en lista -> editar -> eliminar
- [ ] Verificar que templates publicos se ven pero NO se pueden editar/eliminar
- [ ] Verificar que "Usar template" pre-llena el form correctamente (gym y cardio)
- [ ] Verificar dark mode en todos los componentes nuevos
- [ ] Opcional: eliminar `WorkoutTemplateManager.tsx` viejo y pagina `/dashboard/templates/workouts/`
- [ ] Crear feature branch, commits, y PR
