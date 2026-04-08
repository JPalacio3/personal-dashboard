# Mobile Keyboard Scroll Fix + Unsaved Changes Guard — Implementation Guide

**Fecha:** 2026-04-07
**Objetivo:** Implementar scroll-aware keyboard en TODOS los formularios de la app para que los inputs siempre sean visibles cuando el teclado virtual aparece en movil. Tambien agregar guardia de cambios sin guardar donde falte.

**Contexto tecnico:**
- `interactiveWidget: 'overlays-content'` en el viewport meta hace que el teclado se superponga sin redimensionar el viewport
- `scrollIntoView` dentro de `position: fixed; overflow-y: auto` puede scrollear el body en vez del contenedor (Brave/Chromium)
- Se resuelve con: callback ref + `container.scrollBy()` manual + `paddingBottom: 50vh` (para Dialogs/Sheets/Modals)
- Para paginas completas: scroll del body con `scrollIntoView` funciona, pero hay que verificar en cada caso

**Hook disponible:** `lib/hooks/useKeyboardAwareScroll.ts`
- Usa callback ref (compatible con Radix Portals)
- Agrega padding-bottom automatico en movil
- Scroll manual con `container.scrollBy()` en vez de `scrollIntoView`
- Doble intento de scroll (150ms + 400ms) para cubrir la animacion del teclado

**Hook de guardia:** `lib/hooks/useUnsavedChanges.ts` + `components/ui/UnsavedChangesDialog.tsx`
- Cubre: browser close/refresh, back button SPA, navegacion programatica
- Para Dialogs: interceptar `onOpenChange` para cubrir X/overlay/Escape

---

## Leyenda

- KS = Keyboard Scroll (hacer visible el input cuando el teclado aparece)
- UG = Unsaved Changes Guard (confirmacion antes de perder cambios)

---

## 1. Workouts — Dialogs/Modals (position: fixed)

> Estos usan `useKeyboardAwareScroll` con callback ref en el contenedor del Dialog/Sheet.

### 1.1 WorkoutTemplatePanel (GymTemplateForm + CardioTemplateForm)
- **Archivo:** `components/workouts/templates/WorkoutTemplatePanel.tsx`
- **Tipo:** Dialog fullscreen en movil
- [x] KS — `useKeyboardAwareScroll` aplicado al DialogContent
- [x] UG — `useUnsavedChanges` en ambos forms + interceptor `onOpenChange` en Dialog

---

## 2. Workouts — Paginas completas

> Formularios que ocupan una pagina entera. El scroll es del body/page, no de un contenedor fixed.
> Necesitan un enfoque diferente: listener de `focusin` en el form que haga `scrollIntoView` del input enfocado.

### 2.1 WorkoutForm (Gym — crear/editar entrenamiento)
- **Archivo:** `components/workouts/WorkoutForm.tsx`
- **Tipo:** Pagina con ejercicios colapsables (CollapsibleExerciseCard)
- **Inputs:** name, date, duration, calorias, notes + N ejercicios con combobox, sets, reps, weight
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(form.formState.isDirty)`

### 2.2 RunningForm
- **Archivo:** `components/workouts/cardio/RunningForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** name, date, duration, distance, pace, elevacion, FC, calorias, notes
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(form.formState.isDirty)`

### 2.3 CyclingForm
- **Archivo:** `components/workouts/cardio/CyclingForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** name, date, duration, distance, avgSpeed, maxSpeed, elevacion, FC, calorias, notes
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(form.formState.isDirty)`

### 2.4 SwimmingForm
- **Archivo:** `components/workouts/cardio/SwimmingForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** name, date, duration, distance, largos, piscina, estilo, FC, calorias, notes
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(form.formState.isDirty)`

---

## 3. Nutrition

### 3.1 MealForm (crear/editar comida)
- **Archivo:** `components/nutrition/MealForm.tsx`
- **Tipo:** Pagina con food items colapsables (CollapsibleFoodCard)
- **Inputs:** name, mealType, date, notes + N foodItems con name, quantity, unit, calorias, protein, carbs, fats
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(form.formState.isDirty)`

---

## 4. Finance

### 4.1 TransactionForm
- **Archivo:** `components/finance/TransactionForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** tipo, categoria, monto, moneda, descripcion, fecha, fuente, cuenta/tarjeta
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.2 FinancialAccountForm
- **Archivo:** `components/finance/accounts/FinancialAccountForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** tipo, nombre, balance, moneda
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.3 CreditCardForm
- **Archivo:** `components/finance/cards/CreditCardForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** nombre, limite, balance, tasa, dia corte, dia pago, color
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.4 InvestmentForm
- **Archivo:** `components/finance/InvestmentForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** tipo, nombre, monto, valor actual, fecha, notas
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.5 BudgetForm
- **Archivo:** `components/finance/BudgetForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** categoria, limite, mes
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.6 FiscalIncomeForm
- **Archivo:** `components/finance/fiscal/FiscalIncomeForm.tsx`
- **Tipo:** Card inline expandible
- **Inputs:** regimen, descripcion, monto bruto, ISR retenido, pagador, RFC, periodo
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.7 FiscalDeductionForm
- **Archivo:** `components/finance/fiscal/FiscalDeductionForm.tsx`
- **Tipo:** Card inline expandible
- **Inputs:** regimen, categoria, descripcion, monto, folio, beneficiario, RFC, periodo
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 4.8 WalletForm (OnChain)
- **Archivo:** `components/finance/onchain/WalletForm.tsx`
- **Tipo:** Card inline colapsable
- **Inputs:** address, label, network, chainId
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges && isOpen)`

### 4.9 CovalentKeyForm (OnChain)
- **Archivo:** `components/finance/onchain/CovalentKeyForm.tsx`
- **Tipo:** Card inline colapsable
- **Inputs:** apiKey
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges && isOpen)` agregado

### 4.10 ArbiscanKeyForm (OnChain)
- **Archivo:** `components/finance/onchain/ArbiscanKeyForm.tsx`
- **Tipo:** Card inline colapsable
- **Inputs:** apiKey
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges && isOpen)` agregado

---

## 5. Family CRM

### 5.1 FamilyMemberForm
- **Archivo:** `components/family/FamilyMemberForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** nombre, relacion, cumpleanos, email, telefono, notas + N fechas importantes
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

### 5.2 EventForm
- **Archivo:** `components/family/EventForm.tsx`
- **Tipo:** Modal custom (div-based, position: fixed)
- **Inputs:** titulo, descripcion, fecha, miembro, ubicacion, recurrencia
- [x] KS — `useKeyboardAwareScroll` aplicado al contenedor scrollable del modal
- [x] UG — Ya tiene `useUnsavedChanges(hasChanges)`

---

## 6. Settings

### 6.1 ProfileForm
- **Archivo:** `components/settings/ProfileForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** nombre, bio, telefono, cumpleanos, pais, ciudad, timezone
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges)` agregado con onChange tracker

### 6.2 PasswordForm
- **Archivo:** `components/settings/PasswordForm.tsx`
- **Tipo:** Pagina de formulario
- **Inputs:** password actual, nuevo password, confirmar password
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges)` agregado con onChange tracker

### 6.3 AddCredentialModal
- **Archivo:** `components/settings/AddCredentialModal.tsx`
- **Tipo:** Dialog (Radix)
- **Inputs:** proveedor, apiKey, label
- [x] KS — `useKeyboardAwareScroll` aplicado al DialogContent
- [x] UG — `useUnsavedChanges` + interceptor `onOpenChange` agregados

### 6.4 CategoryManager
- **Archivo:** `components/settings/CategoryManager.tsx`
- **Tipo:** Modal inline (div-based)
- **Inputs:** nombre, descripcion, icono, color, padre
- [x] KS — `useKeyboardAwareScroll` aplicado al contenedor del modal
- [x] UG — `useUnsavedChanges(hasChanges && showModal)` agregado

---

## 7. Auth

### 7.1 LoginForm
- **Archivo:** `components/auth/LoginForm.tsx`
- **Tipo:** Pagina de formulario (centrada)
- **Inputs:** email, password
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [ ] UG — NO tiene guardia (baja prioridad, datos temporales)

### 7.2 RegisterForm
- **Archivo:** `components/auth/RegisterForm.tsx`
- **Tipo:** Pagina de formulario (centrada)
- **Inputs:** nombre, email, password, confirmar password
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges)` agregado con onChange tracker

### 7.3 ForgotPasswordForm
- **Archivo:** `app/forgot-password/ForgotPasswordForm.tsx`
- **Tipo:** Pagina de formulario (centrada)
- **Inputs:** email
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [ ] UG — NO tiene guardia (baja prioridad, un solo campo)

### 7.4 ResetPasswordForm
- **Archivo:** `app/reset-password/ResetPasswordForm.tsx`
- **Tipo:** Pagina de formulario (centrada)
- **Inputs:** password, confirmar password
- [x] KS — `usePageKeyboardScroll` aplicado al form
- [x] UG — `useUnsavedChanges(hasChanges)` agregado con onChange tracker

---

## Resumen — COMPLETADO 2026-04-08

### Keyboard Scroll (KS) — 27 componentes completados
- Hook `usePageKeyboardScroll` creado en `lib/hooks/usePageKeyboardScroll.ts` para formularios de pagina
- `useKeyboardAwareScroll` usado para modales/dialogs con `position: fixed`
- Todos los formularios tienen scroll-to-focused en movil

### Unsaved Changes Guard (UG) — 7 componentes agregados
| Componente | Implementacion |
|------------|---------------|
| ProfileForm | `useUnsavedChanges(hasChanges)` + onChange tracker |
| RegisterForm | `useUnsavedChanges(hasChanges)` + onChange tracker |
| PasswordForm | `useUnsavedChanges(hasChanges)` + onChange tracker |
| ResetPasswordForm | `useUnsavedChanges(hasChanges)` + onChange tracker |
| AddCredentialModal | `useUnsavedChanges` + interceptor `onOpenChange` |
| CategoryManager | `useUnsavedChanges(hasChanges && showModal)` |
| CovalentKeyForm | `useUnsavedChanges(hasChanges && isOpen)` |
| ArbiscanKeyForm | `useUnsavedChanges(hasChanges && isOpen)` |

**No implementados (baja prioridad):** LoginForm UG, ForgotPasswordForm UG

### Notas de implementacion

**Para paginas completas (Page scroll):**
- Crear un hook `usePageKeyboardScroll` o adaptar `useKeyboardAwareScroll` para que funcione con el scroll del body
- Listener `focusin` en el `<form>` o en un wrapper
- `element.scrollIntoView({ behavior: 'smooth', block: 'center' })` funciona correctamente cuando NO estamos dentro de `position: fixed`
- Probar en Brave movil para confirmar

**Para Dialogs/Modals (position: fixed):**
- Usar `useKeyboardAwareScroll` existente (callback ref + `container.scrollBy` manual + padding-bottom)
- Interceptar `onOpenChange` del Dialog para la guardia de cambios

**Para Cards inline colapsables:**
- Evaluar caso por caso: si el card esta dentro de una pagina scrollable, usar el enfoque Page
- Si el card abre un modal/overlay fixed, usar el enfoque Dialog

**Para el Unsaved Changes Guard:**
- Forms con `react-hook-form`: usar `form.formState.isDirty`
- Forms con `useState` manual: agregar `const [hasChanges, setHasChanges] = useState(false)` + `onChange` handler
- Dialogs: agregar interceptor `onOpenChange` (como en WorkoutTemplatePanel)
