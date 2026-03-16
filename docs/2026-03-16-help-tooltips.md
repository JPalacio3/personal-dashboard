# Reporte: Iconos de Ayuda (Tooltips) en Formularios

**Fecha:** 2026-03-16
**Tipo:** Feature
**Branch:** feature/wallet-filter-pnl-export

---

## Resumen

Se agregaron iconos de ayuda ("?") con tooltips informativos a todos los campos de formularios del dashboard. Los tooltips muestran una breve explicacion del campo y rangos de valores recomendados.

## Comportamiento

- **Desktop:** El tooltip se muestra al pasar el cursor (hover) sobre el icono "?"
- **Mobile:** El tooltip se muestra al tocar (tap) el icono, y se cierra al tocar fuera

## Componente Creado

- `components/ui/HelpTooltip.tsx` - Componente reutilizable con soporte dual hover/click

## Archivos Modificados (13 formularios)

### Gimnasio
| Archivo | Campos con Tooltip |
|---------|-------------------|
| `WorkoutForm.tsx` | Nombre, Fecha, Duracion, Calorias, Notas |
| `CollapsibleExerciseCard.tsx` | Tipo de Ejercicio, Grupo Muscular, Equipo, Series, Reps, Peso, Detalle por serie |
| `SwimmingForm.tsx` | Nombre, Fecha, Duracion, Distancia, Vueltas, Alberca, Estilo, FC Promedio, Calorias, Notas |
| `RunningForm.tsx` | Nombre, Fecha, Duracion, Distancia, Pace, Desnivel, FC Promedio, Calorias, Notas |
| `CyclingForm.tsx` | Nombre, Fecha, Duracion, Distancia, Vel. Promedio, Vel. Maxima, Desnivel, FC Promedio, Calorias, Notas |

### Finanzas
| Archivo | Campos con Tooltip |
|---------|-------------------|
| `TransactionForm.tsx` | Tipo, Monto, Categoria, Fecha, Descripcion, Cuenta de Origen, Tarjeta de Credito, Cuenta Destino |
| `FinancialAccountForm.tsx` | Tipo de Cuenta, Nombre, Balance Inicial, Moneda |
| `CreditCardForm.tsx` | Nombre, Limite de Credito, Saldo Actual, Tasa de Interes, Dia de Corte, Dia de Pago, Color |
| `WalletForm.tsx` | Direccion, Nombre, Red |

### Nutricion
| Archivo | Campos con Tooltip |
|---------|-------------------|
| `MealForm.tsx` | Nombre, Tipo, Fecha, Notas |
| `CollapsibleFoodCard.tsx` | Nombre, Cantidad, Unidad, Cal, Prot, Carbs, Grasas |

### Familia CRM
| Archivo | Campos con Tooltip |
|---------|-------------------|
| `FamilyMemberForm.tsx` | Nombre, Relacion, Cumpleaños, Correo, Telefono, Notas, Nombre del evento, Fecha |

## Implementacion Tecnica

- Sin dependencias externas nuevas (CSS puro + estado React)
- Tooltip posicionado con CSS absolute + z-50
- Soporte para dark mode
- Click outside para cerrar en mobile
- `group-hover` de Tailwind para hover en desktop
- `pointer-events-none` para evitar interferencia con inputs

## Total: ~70 campos con tooltips informativos
