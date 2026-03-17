# fiscal-sat

---
**version**: 1.0.0
**last_updated**: 2026-03-17
**category**: Módulo Fiscal SAT (ISR, Regímenes, Deducciones)
**priority**: ALTA
**dependencies**: prisma@5.22.0
---

## Cuando invocar esta skill

**Auto-invocar con keywords:** `fiscal`, `SAT`, `ISR`, `regimen`, `regímenes`, `deduccion`, `ingreso fiscal`, `Anexo 8`, `cedula`, `retencion`, `base gravable`, `cuota fija`, `isr-engine`, `isr-tables`, `FiscalProfile`, `FiscalIncome`, `FiscalDeduction`, `tope de deducciones`, `UMA`, `provisional`, `anual`

---

## Reglas Críticas (NUNCA romper)

1. **NUNCA queries sin `userId`** — datos fiscales siempre aislados por usuario
2. **NUNCA modificar tablas ISR sin verificar fuente oficial SAT** — usar Anexo 8 vigente
3. **NUNCA usar `upsert` con userId null** en CatalogItem — usar `findFirst` + `create`/`update`
4. **NUNCA `deleteMany` sin filtrar por `catalogType`** — causa FK violations con otros módulos
5. **SIEMPRE `prisma.$transaction()`** para recalcular ISR (múltiples snapshots mensuales + anual)
6. **SIEMPRE verificar ownership** vía `fiscalProfile.userId` o `userId` directo
7. **SIEMPRE serializar fechas** antes de pasar de Server Component a Client Component

---

## Arquitectura del Módulo

```
Módulo Fiscal SAT
├── ISR Engine (funciones puras, sin DB)
│   ├── isr-tables.ts → Tablas Anexo 8 2026 (mensual + anual) + constantes UMA
│   └── isr-engine.ts → calculateIsr, provisional acumulativo, anual, deducciones
├── Validaciones
│   └── fiscal.ts → Zod schemas (perfil, ingresos, deducciones)
├── Server Actions (9 acciones)
│   └── actions.ts → CRUD perfil/ingresos/deducciones + recalcular ISR + vincular TX
├── Seeds
│   └── catalog-items-fiscal.ts → 32 categorías de deducción (personal + por régimen)
└── UI (13 componentes)
    ├── Onboarding: FiscalProfileSetup
    ├── Dashboard: FiscalDashboardClient, FiscalProfileCard, FiscalYearSelector
    ├── Resumen: FiscalSummaryCards (4 cards), DeductionCapProgress
    ├── Ingresos: FiscalIncomeForm, FiscalIncomeTable
    ├── Deducciones: FiscalDeductionForm, FiscalDeductionTable
    ├── ISR: IsrCalculationCard, IsrMonthlyBreakdown
    └── Integración: TransactionLinker
```

---

## Schema (4 modelos + 3 enums)

### Modelos

| Modelo | Tabla | Propósito |
|--------|-------|-----------|
| `FiscalProfile` | `fiscal_profiles` | Perfil fiscal del usuario (regímenes, RFC, año fiscal) |
| `FiscalIncome` | `fiscal_incomes` | Ingresos por régimen con ISR retenido |
| `FiscalDeduction` | `fiscal_deductions` | Deducciones con categoría y límites |
| `FiscalIsrCalculation` | `fiscal_isr_calculations` | Snapshots de cálculo ISR (mensual + anual) |

### Enums

| Enum | Valores |
|------|---------|
| `TaxRegime` | R605_SUELDOS, R612_EMPRESARIAL, R607_ENAJENACION, R606_ARRENDAMIENTO, R614_INTERESES, R611_DIVIDENDOS |
| `FiscalIncomeSource` | TRANSACTION, MANUAL, ONCHAIN |
| `ArrendamientoDeductionMode` | BLIND_35, REAL_EXPENSES |

### Relaciones clave

```
FiscalProfile → User (1:1 via userId unique)
FiscalIncome → FiscalProfile (N:1) + Transaction? (1:1 opcional)
FiscalDeduction → User (N:1) + CatalogItem (N:1 via categoryId)
FiscalIsrCalculation → User (N:1)
```

---

## Archivos del Módulo

### Core Logic (`code/lib/finance/fiscal/`)

| Archivo | Responsabilidad |
|---------|----------------|
| `isr-tables.ts` | Tablas ISR mensuales/anuales Anexo 8 2026, constantes UMA, límites de deducciones |
| `isr-engine.ts` | Funciones puras: calculateIsr, calculateMonthlyProvisionalIsr (acumulativo), calculateAnnualIsr, getDeductionUsageByCategory, getGlobalDeductionUsage, calculateBlindDeduction |

### Server Actions (`code/app/dashboard/finance/fiscal/actions.ts`)

| Action | Propósito |
|--------|-----------|
| `upsertFiscalProfile` | Crear/actualizar perfil (max 3 regímenes, arrendamientoMode condicional) |
| `createFiscalIncome` | Nuevo ingreso, netAmount = gross - withheld |
| `updateFiscalIncome` | Editar ingreso, verificar ownership via fiscalProfile |
| `deleteFiscalIncome` | Eliminar ingreso |
| `createFiscalDeduction` | Nueva deducción, validar categoría compatible con régimen |
| `updateFiscalDeduction` | Editar deducción |
| `deleteFiscalDeduction` | Eliminar deducción |
| `recalculateIsr` | Motor ISR completo → snapshots mensuales + anual |
| `linkTransactionToIncome` | Crear FiscalIncome desde Transaction existente |

### UI Components (`code/components/finance/fiscal/`)

| Componente | Tipo | Propósito |
|------------|------|-----------|
| `FiscalProfileSetup.tsx` | Client | Onboarding: selección de regímenes |
| `FiscalProfileCard.tsx` | Server | Badges regímenes, RFC, año |
| `FiscalYearSelector.tsx` | Client | Selector año fiscal 2024-2030 |
| `FiscalSummaryCards.tsx` | Client | 4 cards: ingreso, retenido, causado, saldo |
| `DeductionCapProgress.tsx` | Client | Barras de progreso por categoría + tope global |
| `FiscalIncomeForm.tsx` | Client | CRUD ingresos con selector de régimen |
| `FiscalIncomeTable.tsx` | Client | Tabla con filtros por régimen y mes |
| `FiscalDeductionForm.tsx` | Client | CRUD deducciones con indicador de límite |
| `FiscalDeductionTable.tsx` | Client | Tabla agrupada por categoría |
| `IsrCalculationCard.tsx` | Server | Desglose paso a paso del cálculo ISR |
| `IsrMonthlyBreakdown.tsx` | Client | Tabla 12 meses acumulativos |
| `TransactionLinker.tsx` | Client | Vincular transacciones existentes a ingresos fiscales |
| `FiscalDashboardClient.tsx` | Client | Orquestador principal + CSV export |

### Pages

| Ruta | Archivo |
|------|---------|
| `/dashboard/finance/fiscal` | `code/app/dashboard/finance/fiscal/page.tsx` |

### Validaciones (`code/lib/validations/fiscal.ts`)

| Schema | Campos principales |
|--------|--------------------|
| `FiscalProfileSchema` | regimes (array 1-3), fiscalYear (2024-2030), rfc? (regex RFC mexicano), arrendamientoMode? |
| `FiscalIncomeSchema` | regime, source, grossAmount (positive), isrWithheld (>=0), payerName?, period, date |
| `FiscalDeductionSchema` | categoryId (cuid), regime?, amount (positive), receiptNumber?, period, date |

### Seeds (`code/prisma/seeds/catalog-items-fiscal.ts`)

32 categorías `fiscal_deduction_category` organizadas por grupo:

| Grupo | Cantidad | Ejemplos |
|-------|----------|----------|
| Personales (todos los regímenes) | 14 | Gastos médicos, lentes, ahorro retiro, colegiaturas, donativos |
| R612 Empresarial | 8 | Sueldos empleados, IMSS, renta local, activo fijo |
| R606 Arrendamiento | 5 | Mantenimiento inmueble, predial, seguros |
| R607 Enajenación | 5 | Costo adquisición, gastos notariales, avalúos |

**Metadata JSON por categoría:** `capType` (fixed/umas/income_pct/salary_pct/tuition/null), `capValue`, `regimes[]`, `exempt`

---

## Motor ISR — Cálculo

### ISR Provisional Acumulativo (mensual)

```
1. Acumular ingresos enero → mes actual
2. Acumular deducciones enero → mes actual
3. Base gravable = ingresos - deducciones
4. Ubicar en tabla MENSUAL × meses transcurridos
5. Excedente = base - límite inferior
6. ISR causado = cuota fija + (excedente × tasa)
7. ISR a pagar = ISR causado - retenciones - pagos provisionales previos
```

### ISR Anual

```
1. Sumar TODOS los ingresos del año (todos los regímenes)
2. Aplicar deducciones anuales (con tope global)
3. Calcular con tabla ANUAL
4. Restar retenciones totales del año
5. Resultado: ISR a pagar o ISR a favor
```

### Tope de Deducciones Personales

```
Tope global = min(5 UMAs anuales ≈ $198,140, 15% de ingresos totales)
Exentos del tope: ahorro para retiro ($152,000), donativos (7% ingresos)
```

---

## Regímenes Fiscales Soportados

| Clave | Régimen | Retención típica |
|-------|---------|-----------------|
| R605 | Sueldos y Salarios | Patrón retiene según tabla |
| R612 | Actividad Empresarial y Profesional | Clientes retienen ~10% |
| R607 | Enajenación de Bienes | Variable |
| R606 | Arrendamiento | Inquilinos retienen 10% |
| R614 | Ingresos por Intereses | Banco retiene ISR |
| R611 | Ingresos por Dividendos | Empresa retiene ISR |

---

## Integración con TransactionList

`TransactionList.tsx` incluye badge ámbar "Sin registro fiscal" en transacciones tipo ingreso que no tienen `fiscalIncome` vinculado. Query en `finance/page.tsx` incluye `fiscalIncome: { select: { id: true } }`.

---

## Troubleshooting

```bash
# Ver perfil fiscal de un usuario
docker exec dashboard-postgres psql -U dashboard_user -d dashboard -c \
  "SELECT id, user_id, regimes, fiscal_year, rfc FROM fiscal_profiles;"

# Ver ingresos fiscales
docker exec dashboard-postgres psql -U dashboard_user -d dashboard -c \
  "SELECT regime, description, gross_amount, isr_withheld, net_amount, period FROM fiscal_incomes ORDER BY period;"

# Ver deducciones con categoría
docker exec dashboard-postgres psql -U dashboard_user -d dashboard -c \
  "SELECT fd.description, fd.amount, ci.name as category FROM fiscal_deductions fd JOIN catalog_items ci ON fd.category_id = ci.id ORDER BY fd.period;"

# Ver cálculos ISR
docker exec dashboard-postgres psql -U dashboard_user -d dashboard -c \
  "SELECT period, is_annual, total_income, total_deductions, taxable_base, gross_isr, total_withheld, isr_payable, isr_in_favor FROM fiscal_isr_calculations ORDER BY period;"

# Ejecutar seeds (SIEMPRE desde host, NO desde Docker)
cd /home/badfaceserverlap/personal-dashboard/code && npm run prisma:seed
```
