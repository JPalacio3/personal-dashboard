# BACKEND_API — Finanzas (REST mobile)

> Contrato de los endpoints REST dedicados para `recurring_bill` e `installment_debt`.
> Estas entidades **NO van por sync** (`BACKEND_SCHEMA.md` las marca `[no sync MVP]`):
> el cliente mobile las consume vía los endpoints REST descritos aquí.
>
> **Estado:** propuesta de contrato — los endpoints todavía no están implementados.
> **Última actualización:** 2026-05-15

---

## 0. Convenciones generales

Aplican a **todos** los endpoints de este documento. Siguen las mismas convenciones
que `/api/mobile/sync/*` y `/api/mobile/catalog`.

### Base path

```
/api/mobile/finance
```

### Autenticación

Todas las rutas exigen JWT mobile (NO sesión NextAuth):

```
Authorization: Bearer <accessToken>
```

El middleware (`handleMobileAuth`) valida token + dispositivo. Si falla:

```
HTTP 401
{ "error": "unauthorized", "message": "Invalid or expired access token" }
```

El `userId` se deriva del token — **nunca** se acepta `userId` en body ni query.
Todo registro se filtra siempre por `userId` del token (aislamiento de usuario).

### Headers

| Header | Request | Notas |
|--------|---------|-------|
| `Authorization: Bearer <jwt>` | Obligatorio | Todas las rutas |
| `Content-Type: application/json` | Obligatorio en POST/PUT | — |
| `If-None-Match: "<etag>"` | Opcional en GET (listados) | Habilita 304 |

CORS: los headers se inyectan globalmente vía `next.config.ts#headers()`.
Cada ruta expone `OPTIONS` → `204 No Content` (preflight).

### Formato de fechas

Todas las fechas viajan como **ISO 8601 string** en UTC (`2026-05-15T00:00:00.000Z`),
tanto en request como en response. Los campos solo-fecha (`startDate`, `endDate`)
se interpretan a medianoche.

### Códigos de estado

| Código | Cuándo |
|--------|--------|
| `200 OK` | GET / PUT / DELETE exitoso |
| `201 Created` | POST exitoso |
| `304 Not Modified` | GET con `If-None-Match` coincidente |
| `400 Bad Request` | Body inválido (falla validación Zod) |
| `401 Unauthorized` | Token ausente / inválido / expirado |
| `404 Not Found` | El `id` no existe o no pertenece al usuario |
| `500 Internal Server Error` | Error no controlado |

### Formato de errores

**Validación (400):**

```json
{
  "error": "Invalid request",
  "details": {
    "formErrors": [],
    "fieldErrors": { "amount": ["El monto debe ser positivo"] }
  }
}
```

`details` es la salida directa de `zodError.flatten()`.

**No encontrado (404):**

```json
{ "error": "not_found", "message": "Bill not found" }
```

**Auth (401):**

```json
{ "error": "unauthorized", "message": "Missing bearer token" }
```

### Paginación

**No hay paginación.** `recurring_bill` e `installment_debt` son entidades de baja
cardinalidad (decenas por usuario). Los listados devuelven el conjunto completo de
registros activos (`deletedAt = null`) y usan **ETag/304** para evitar transferencias
redundantes — mismo patrón que `/api/mobile/catalog`.

### ETag

Los listados (`GET`) calculan un ETag a partir del `max(updatedAt)` de los registros
del usuario:

```
ETag: "<sha1(maxUpdatedAt)>"
Cache-Control: private, no-cache
```

Si el cliente envía `If-None-Match` con el ETag vigente → `304` sin body.
Cualquier POST/PUT/DELETE cambia el `max(updatedAt)` y por tanto invalida el ETag.

---

## 1. Recurring Bills

Recurso: bills/ingresos recurrentes. Modelo `RecurringBill` (`recurring_bills`).

### 1.1 Objeto `Bill` (response)

```jsonc
{
  "id": "clxxxxxxxxxxxxxxxxxxxxxxx",
  "name": "Netflix",
  "kind": "SUBSCRIPTION",            // SUBSCRIPTION|UTILITY|RENT|INSURANCE|LOAN|MEMBERSHIP|OTHER
  "amount": 219.0,
  "currency": "MXN",                 // MXN | USD
  "frequency": "MONTHLY",            // DAILY|WEEKLY|BIWEEKLY|MONTHLY|BIMONTHLY|QUARTERLY|YEARLY
  "dayOfMonth": 15,                  // 1-31 · requerido para MONTHLY/BIMONTHLY/QUARTERLY/YEARLY, si no null
  "dayOfWeek": null,                 // 0-6 (0=domingo, JS) · requerido para WEEKLY/BIWEEKLY, si no null
  "startDate": "2026-01-15T00:00:00.000Z",
  "endDate": null,
  "fromAccountId": null,
  "creditCardId": "clyyyyyyyyyyyyyyyyyyyyyyy",
  "categoryId": null,
  "isAutoCharge": false,
  "reminderDaysBefore": 3,
  "isIncome": false,
  "isActive": true,
  "notes": null,
  "icon": "🎬",
  "color": "#E50914",
  "lastChargedAt": null,
  "createdAt": "2026-01-10T18:22:00.000Z",
  "updatedAt": "2026-05-01T09:00:00.000Z",

  // Relaciones embebidas (resumen — null si no aplica):
  "fromAccount": null,
  "creditCard": { "id": "cly...", "name": "BBVA Oro", "color": "#1E40AF" },
  "category": null,

  // Campo derivado (calculado por el backend, solo lectura):
  "nextDueDate": "2026-05-15T00:00:00.000Z"   // próxima ocurrencia ≥ hoy, o null si el bill terminó
}
```

`fromAccount` shape: `{ id, name, icon }` · `creditCard`: `{ id, name, color }` ·
`category`: `{ id, name, icon, color }`.

> **`dayOfWeek` (decisión 2026-05-15):** el motor de recurrencia **honra** `dayOfWeek`
> para WEEKLY/BIWEEKLY — las ocurrencias caen en ese día de la semana (0=domingo).
> Es obligatorio para esas frecuencias. `BillFormScreen` debe mostrar el selector.

### 1.2 `GET /api/mobile/finance/bills`

Lista todos los bills activos del usuario (`isActive` cualquiera, `deletedAt = null`),
ordenados por `dayOfMonth asc`, luego `name asc`.

**Request:** sin body. Header opcional `If-None-Match`.

**Response `200`:**

```jsonc
{
  "etag": "\"a1b2c3...\"",
  "bills": [ /* Bill[] */ ]
}
```

Headers: `ETag`, `Cache-Control: private, no-cache`.

**Response `304`:** sin body (si `If-None-Match` coincide).

### 1.3 `POST /api/mobile/finance/bills`

Crea un bill. Body validado con `RecurringBillSchema` (`code/lib/validations/bill.ts`).

**Request body:**

```jsonc
{
  "name": "Netflix",                 // requerido, 1-120 chars
  "kind": "SUBSCRIPTION",            // requerido, enum BillKind
  "amount": 219.0,                   // requerido, > 0
  "currency": "MXN",                 // default "MXN"
  "frequency": "MONTHLY",            // requerido, enum RecurrenceFrequency
  "dayOfMonth": 15,                  // requerido si frequency ∈ {MONTHLY,BIMONTHLY,QUARTERLY,YEARLY}; 1-31
  "dayOfWeek": null,                 // requerido si frequency ∈ {WEEKLY,BIWEEKLY}; 0-6 (0=domingo)
  "startDate": "2026-01-15",         // requerido, ISO date o datetime
  "endDate": null,                   // opcional
  "fromAccountId": null,             // opcional, cuid
  "creditCardId": "cly...",          // opcional, cuid
  "categoryId": null,                // opcional, cuid
  "isAutoCharge": false,             // default false
  "reminderDaysBefore": 3,           // default 3, 0-30
  "isIncome": false,                 // default false
  "notes": null,                     // opcional, máx 500
  "icon": "🎬",                       // opcional, máx 20
  "color": "#E50914"                 // opcional, máx 20
}
```

**Reglas de validación cruzada (Zod refine):**

- `dayOfMonth` obligatorio para MONTHLY/BIMONTHLY/QUARTERLY/YEARLY.
- `dayOfWeek` obligatorio para WEEKLY/BIWEEKLY.
- `fromAccountId` y `creditCardId` son **mutuamente excluyentes** — solo una fuente.

**Response `201`:** `{ "bill": { /* Bill */ } }`

### 1.4 `PUT /api/mobile/finance/bills/{id}`

Reemplazo completo del bill. Mismo body y validación que POST (`RecurringBillSchema`).
El cliente envía el objeto completo, no un parche.

- `404` si el `id` no existe o no pertenece al usuario.
- No se permite editar un bill con `deletedAt != null` → `404`.

**Response `200`:** `{ "bill": { /* Bill */ } }`

> `PATCH` (parche parcial) **no se ofrece en MVP** — `BillFormScreen` ya carga el
> objeto completo, así que `PUT` cubre el caso. Se puede agregar después si surge
> una necesidad de update granular.

### 1.5 `DELETE /api/mobile/finance/bills/{id}`

**Soft delete:** setea `deletedAt = now()` (la fila no se borra físicamente).
NO se usa body — el `id` va en la URL.

- `404` si no existe / no pertenece al usuario.
- Idempotente: borrar un bill ya borrado devuelve `200` igualmente.

**Response `200`:**

```json
{ "id": "clx...", "deletedAt": "2026-05-15T12:00:00.000Z" }
```

El cliente usa ese `deletedAt` para purgar el registro de su cache local.

---

## 2. Installment Debts

Recurso: deudas a plazos / MSI. Modelo `InstallmentDebt` (`installment_debts`).

### 2.1 Objeto `Installment` (response)

```jsonc
{
  "id": "clxxxxxxxxxxxxxxxxxxxxxxx",
  "name": "iPhone 17 — 12 MSI",
  "kind": "CC_MSI",                  // CC_MSI | PERSONAL_LOAN | BNPL
  "principal": 24000.0,
  "currency": "MXN",                 // MXN | USD
  "installmentAmount": 2000.0,
  "totalInstallments": 12,           // 1-120
  "paidInstallments": 3,
  "startDate": "2026-02-01T00:00:00.000Z",
  "paymentDay": 5,                   // 1-31
  "creditCardId": "cly...",
  "fromAccountId": null,
  "interestRate": 0,                 // % anual, 0-200
  "notes": null,
  "isActive": true,
  "createdAt": "2026-02-01T10:00:00.000Z",
  "updatedAt": "2026-05-01T09:00:00.000Z",

  // Relaciones embebidas (null si no aplica):
  "fromAccount": null,
  "creditCard": { "id": "cly...", "name": "BBVA Oro", "color": "#1E40AF" },

  // Campos derivados (solo lectura):
  "remainingInstallments": 9,                 // totalInstallments - paidInstallments
  "remainingBalance": 18000.0,                // remainingInstallments * installmentAmount
  "nextPaymentDate": "2026-06-05T00:00:00.000Z" // null si ya está liquidada
}
```

### 2.2 `GET /api/mobile/finance/installments`

Lista las deudas a plazos activas del usuario (`deletedAt = null`),
ordenadas por `startDate desc`, luego `name asc`.

**Request:** sin body. Header opcional `If-None-Match`.

**Response `200`:**

```jsonc
{
  "etag": "\"d4e5f6...\"",
  "installments": [ /* Installment[] */ ]
}
```

**Response `304`:** sin body.

### 2.3 `POST /api/mobile/finance/installments`

Crea una deuda a plazos. Body validado con `InstallmentDebtSchema`
(`code/lib/validations/installment.ts`).

**Request body:**

```jsonc
{
  "name": "iPhone 17 — 12 MSI",      // requerido, 1-120 chars
  "kind": "CC_MSI",                  // requerido, enum InstallmentKind
  "principal": 24000.0,              // requerido, > 0
  "currency": "MXN",                 // default "MXN"
  "installmentAmount": 2000.0,       // requerido, > 0
  "totalInstallments": 12,           // requerido, int 1-120
  "paidInstallments": 0,             // default 0
  "startDate": "2026-02-01",         // requerido, ISO date o datetime
  "paymentDay": 5,                   // requerido, int 1-31
  "creditCardId": "cly...",          // opcional, cuid
  "fromAccountId": null,             // opcional, cuid
  "interestRate": 0,                 // default 0, 0-200
  "notes": null                       // opcional, máx 500
}
```

**Reglas de validación cruzada (Zod refine):**

- `paidInstallments` ≤ `totalInstallments`.
- `kind = "CC_MSI"` exige `creditCardId`.
- `fromAccountId` y `creditCardId` son **mutuamente excluyentes**.

**Response `201`:** `{ "installment": { /* Installment */ } }`

### 2.4 `PUT /api/mobile/finance/installments/{id}`

Reemplazo completo. Mismo body y validación que POST.

- `404` si no existe / no pertenece al usuario / está soft-deleted.

**Response `200`:** `{ "installment": { /* Installment */ } }`

### 2.5 `DELETE /api/mobile/finance/installments/{id}`

**Soft delete:** setea `deletedAt = now()`. Idempotente.

**Response `200`:**

```json
{ "id": "clx...", "deletedAt": "2026-05-15T12:00:00.000Z" }
```

---

## 3. Resumen de rutas

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/mobile/finance/bills` | Listar bills (ETag/304) |
| `POST` | `/api/mobile/finance/bills` | Crear bill |
| `PUT` | `/api/mobile/finance/bills/{id}` | Reemplazar bill |
| `DELETE` | `/api/mobile/finance/bills/{id}` | Soft delete bill |
| `GET` | `/api/mobile/finance/installments` | Listar installments (ETag/304) |
| `POST` | `/api/mobile/finance/installments` | Crear installment |
| `PUT` | `/api/mobile/finance/installments/{id}` | Reemplazar installment |
| `DELETE` | `/api/mobile/finance/installments/{id}` | Soft delete installment |

Cada ruta expone además `OPTIONS` → `204` (preflight CORS).

---

## 4. Notas de implementación (backend)

Para quien implemente estos endpoints:

- Usar `handleMobileAuth(req, async ({ userId }) => { ... })` como en
  `app/api/mobile/catalog/route.ts`.
- Reutilizar `RecurringBillSchema` / `InstallmentDebtSchema` ya existentes para
  validar el body (`safeParse` → 400 con `error.flatten()`).
- Las rutas con `{id}` van en `app/api/mobile/finance/bills/[id]/route.ts`.
- ETag: replicar el patrón de `catalog/route.ts` —
  `createHash("sha1").update(maxUpdatedAt).digest("hex")`.
- `nextDueDate` de bills: reutilizar `getNextDueDate()` de `lib/finance/bills.ts`.
- `nextPaymentDate` de installments: reutilizar el helper de fechas de
  `lib/finance/installments.ts`.
- ⚠️ **Pendiente backend:** el motor `computeFirstOccurrence` en `lib/finance/bills.ts`
  todavía **ignora** `dayOfWeek` para WEEKLY/BIWEEKLY. Según la decisión del
  2026-05-15 debe modificarse para honrarlo **antes** de que el cliente dependa de
  ese comportamiento.
