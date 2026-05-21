# BACKEND_API — Notifications / Push FCM (mobile)

> Contrato de la integración de push notifications (Firebase Cloud Messaging)
> para el cliente Android. Cubre el módulo **B1 — Notifications genérico** del
> plan de integración mobile.
>
> **Estado:** **implementado** — B1 (endpoints) + B2 (cron de reminders).
> Pendiente: aprovisionar la credencial FCM en el entorno (ver §6) y agendar el
> cron (ver §7).
> **Última actualización:** 2026-05-21 — sprint M4 cerrado: `ACHIEVEMENT_UNLOCKED`
> y `WATER_REMINDER` confirmados en producción con `data.kind` en
> `SCREAMING_SNAKE_CASE`. Fuentes de disparo aclaradas en §7.2.

---

## 0. Convenciones generales

Idénticas a `/api/mobile/sync/*` y a `BACKEND_API_FINANCE.md`.

### Base path

```
/api/mobile/notifications
```

### Autenticación

Todas las rutas exigen JWT mobile (NO sesión NextAuth):

```
Authorization: Bearer <accessToken>
```

`handleMobileAuth` valida token + dispositivo (`SyncDevice` no revocado). El
`userId` y el `deviceId` se derivan del token — **nunca** se aceptan en body ni
query. Si falla:

```
HTTP 401
{ "error": "unauthorized", "message": "Invalid or expired access token" }
```

### Headers

| Header | Request | Notas |
|--------|---------|-------|
| `Authorization: Bearer <jwt>` | Obligatorio | Todas las rutas |
| `Content-Type: application/json` | Obligatorio en PUT | — |
| `If-None-Match: "<etag>"` | Opcional en `GET /preferences` | Habilita 304 |

CORS: headers inyectados globalmente vía `next.config.ts#headers()`; cada ruta
expone `OPTIONS` → `204 No Content`.

### Códigos de estado

| Código | Cuándo |
|--------|--------|
| `200 OK` | GET / PUT / DELETE exitoso |
| `304 Not Modified` | `GET /preferences` con `If-None-Match` coincidente |
| `400 Bad Request` | Body inválido (falla validación Zod) |
| `401 Unauthorized` | Token ausente / inválido / expirado / dispositivo revocado |
| `500 Internal Server Error` | Error no controlado |

Errores de validación (`400`): `{ "error": "Invalid request", "details": <zodError.flatten()> }`.

---

## 1. Modelo de datos

### 1.1 FCM token → `SyncDevice` (no hay tabla `PushSubscription`)

El plan original proponía un modelo `PushSubscription` con forma de **Web Push**
(`endpoint` + `keys.p256dh` + `keys.auth`). Esa forma **no aplica a un cliente
Android nativo con FCM**, que solo tiene un *registration token* (un string).

Decisión de diseño: el FCM token se guarda como campo del modelo `SyncDevice`
ya existente — el registro de dispositivos mobile que se crea en el login y se
revoca en el logout. **No se creó ninguna tabla `PushSubscription`.**

```prisma
model SyncDevice {
  id                String    @id   // UUID v4 del cliente = deviceId
  userId            String
  platform          String          // "android" | "ios"
  ...
  fcmToken          String?         // FCM registration token (null = sin push)
  fcmTokenUpdatedAt DateTime?
  revokedAt         DateTime?        // logout lo setea → excluye del push
}
```

Consecuencia: 1 dispositivo = 1 token. El logout, al setear `revokedAt`, ya
excluye al dispositivo de cualquier envío — no hay estado huérfano.

### 1.2 `NotificationKind` (enum)

Valores del enum Prisma. Viajan como **string** en JSON **en formato
`SCREAMING_SNAKE_CASE`** (el cliente parsea con `NotificationKind.fromWire`
que compara con `.name` del enum Kotlin — ver
`shared/notifications/NotificationKind.kt`). No hay mapeo en el sender:
`data.kind` sale del backend con el valor literal del enum Prisma.

Se usan en los toggles de ajustes y en `data.kind` del payload FCM.

| Valor | Módulo | Significado | Fuente de disparo |
|-------|--------|-------------|--------------------|
| `WORKOUT_REMINDER` | gym | Recordatorio de entrenamiento | — (no cableada) |
| `WORKOUT_STREAK_RISK` | gym | Racha de entrenamiento en peligro | — (no cableada) |
| `ACHIEVEMENT_UNLOCKED` | gym | Logro / badge desbloqueado | — server **no emite push hoy** (cliente refresca con `GET /achievements`) |
| `MEAL_REMINDER` | nutrition | Recordatorio de comida | — (no cableada) |
| `WATER_REMINDER` | nutrition | Recordatorio de hidratación | — server **no emite**; cliente programa local con WorkManager |
| `BILL_DUE` | finance | Bill recurrente por vencer | Cron diario (B2) |
| `INSTALLMENT_DUE` | finance | Pago de MSI / deuda por vencer | Cron diario (B2) |
| `FAMILY_EVENT` | family | Evento próximo | Cron diario (B2) |
| `FAMILY_REMINDER` | family | Recordatorio de family CRM | Cron diario (B2) |

### 1.3 `NotificationPreference`

```prisma
model NotificationPreference {
  id          String           @id @default(cuid())
  userId      String
  kind        NotificationKind
  pushEnabled Boolean          @default(true)
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
  @@unique([userId, kind])
}
```

Modelo **opt-out**: la ausencia de fila para un `kind` se interpreta como
`pushEnabled: true`. El `GET` siempre devuelve los 9 `kind` materializados.

Se consume vía **REST dedicado** (este doc), **no** entra al sync delta
(`/sync/pull` · `/sync/push`): es config de baja cardinalidad sin necesidad de
tombstones ni resolución de conflictos.

---

## 2. Registro del FCM token

### 2.1 `PUT /api/mobile/notifications/token`

Registra o actualiza el FCM token del dispositivo actual. **Idempotente** —
sirve tanto para el alta inicial como para la rotación del token (FCM dispara
`onNewToken` de forma independiente al login).

**Request body:**

```jsonc
{
  "fcmToken": "fHq9c...:APA91b..."   // requerido, 1-4096 chars
}
```

`deviceId` y `platform` salen del JWT — **no** se envían en el body.

**Response `200`:**

```json
{ "success": true }
```

**Errores:** `400` body inválido · `401` auth.

### 2.2 `DELETE /api/mobile/notifications/token`

Elimina el FCM token del dispositivo actual (`fcmToken = null`). Para cuando el
usuario apaga las notificaciones **sin cerrar sesión**. Idempotente.

> En el logout normal **no hace falta** llamarlo: `POST /auth/logout` ya setea
> `SyncDevice.revokedAt`, lo que excluye al dispositivo de todo envío.

**Request:** sin body.

**Response `200`:** `{ "success": true }`

### 2.3 `POST /api/mobile/notifications/test`

Envía un push de prueba **al propio dispositivo** que hace la petición. Para QA
del cliente (notificación + deeplink) y para un botón "enviar notificación de
prueba" en ajustes. No dispara reminders reales ni afecta a otros usuarios.

**Request body (todo opcional):**

```jsonc
{
  "kind": "BILL_DUE",   // default "BILL_DUE" — cualquier valor de NotificationKind
  "entityId": "clx..."   // default "test" — útil para probar un deeplink real
}
```

El `module` se deriva del `kind`. El push llega con `data.title`/`data.body` de
prueba y el `deeplink` correspondiente.

**Response `200`:** `{ "success": true, "messageId": "projects/.../messages/..." }`

**Errores:**

| Código | `error` | Causa |
|--------|---------|-------|
| `409` | `no_fcm_token` | El dispositivo no registró su token (llamar `PUT /token` antes) |
| `502` | `fcm_send_failed` | FCM rechazó el envío (incluye `status` y `tokenInvalid`) |
| `503` | `fcm_not_configured` | `FCM_SERVICE_ACCOUNT_BASE64` no está en el servidor |

---

## 3. Preferencias / toggles

### 3.1 `GET /api/mobile/notifications/preferences`

Devuelve los 9 toggles del usuario (los `kind` sin fila → `pushEnabled: true`).
Usa **ETag/304** — mismo patrón que `/api/mobile/catalog`.

**Request:** sin body. Header opcional `If-None-Match`.

**Response `200`:**

```jsonc
{
  "etag": "\"a1b2c3...\"",
  "preferences": [
    { "kind": "WORKOUT_REMINDER",     "pushEnabled": true  },
    { "kind": "WORKOUT_STREAK_RISK",  "pushEnabled": true  },
    { "kind": "ACHIEVEMENT_UNLOCKED", "pushEnabled": true  },
    { "kind": "MEAL_REMINDER",        "pushEnabled": false },
    { "kind": "WATER_REMINDER",       "pushEnabled": true  },
    { "kind": "BILL_DUE",             "pushEnabled": true  },
    { "kind": "INSTALLMENT_DUE",      "pushEnabled": true  },
    { "kind": "FAMILY_EVENT",         "pushEnabled": true  },
    { "kind": "FAMILY_REMINDER",      "pushEnabled": true  }
  ]
}
```

Headers: `ETag`, `Cache-Control: private, no-cache`.

**Response `304`:** sin body (si `If-None-Match` coincide).

### 3.2 `PUT /api/mobile/notifications/preferences`

Actualiza un **subconjunto** de toggles (upsert por `kind`). Los `kind` no
incluidos en el body quedan intactos. Devuelve el set completo actualizado.

**Request body:**

```jsonc
{
  "preferences": [
    { "kind": "MEAL_REMINDER", "pushEnabled": false },
    { "kind": "BILL_DUE",      "pushEnabled": true  }
  ]
}
```

- `preferences`: 1-9 items. `kind` debe ser un valor del enum; `pushEnabled` boolean.

**Response `200`:** mismo shape que el `GET` (`{ etag, preferences }`), con el
set completo de 9 ya actualizado.

**Errores:** `400` body inválido · `401` auth.

---

## 4. Payload de los push entrantes (FCM HTTP v1)

El backend envía mensajes **data-only** (sin bloque `notification`). La app
**siempre** procesa el mensaje y construye la notificación ella misma — así los
deeplinks funcionan con la app en background y cerrada.

Mensaje tal como sale de FCM HTTP v1:

```jsonc
{
  "message": {
    "token": "<fcmToken del dispositivo>",
    "android": { "priority": "high" },
    "data": {
      "kind": "BILL_DUE",                       // valor de NotificationKind
      "module": "finance",                      // gym | nutrition | finance | family
      "entityId": "clx...",                     // id de la entidad para el deeplink
      "title": "Netflix vence en 3 días",
      "body": "219.00 MXN el 15 de mayo",
      "deeplink": "pdash://finance/clx..."       // pdash://<module>/<entityId> si no se especifica
    }
  }
}
```

Notas para el cliente Android:

- Todos los valores de `data` son **strings** (requisito de FCM).
- `android.priority: "high"` va incluido — necesario para que los mensajes
  data-only se entreguen con la app matada.
- El mapeo `module → pantalla`: `gym` → workout/exercise · `nutrition` → meal ·
  `finance` → bill/installment/transaction · `family` → event/member.
- La app debe consultar los toggles (`GET /preferences`) y respetar el
  `pushEnabled` del `kind` recibido aunque el push haya llegado igualmente
  (defensa en profundidad — el backend ya filtra por `pushEnabled` antes de
  enviar).

---

## 5. Resumen de rutas

| Método | Ruta | Descripción |
|--------|------|-------------|
| `PUT` | `/api/mobile/notifications/token` | Registrar / rotar FCM token |
| `DELETE` | `/api/mobile/notifications/token` | Quitar FCM token (apagar push) |
| `POST` | `/api/mobile/notifications/test` | Enviar push de prueba al propio dispositivo |
| `GET` | `/api/mobile/notifications/preferences` | Leer toggles (ETag/304) |
| `PUT` | `/api/mobile/notifications/preferences` | Actualizar toggles |

Cada ruta expone además `OPTIONS` → `204` (preflight CORS).

---

## 6. Credencial FCM del lado servidor

El backend usa **FCM HTTP v1** y necesita la clave de cuenta de servicio del
proyecto Firebase `personal-dashboard-fe5f7`.

### 6.1 Generación (lado cliente / dueño del proyecto Firebase)

Firebase Console → Configuración del proyecto → **Cuentas de servicio** →
*Generar nueva clave privada* → se descarga un JSON.

### 6.2 Formato esperado por el backend

El JSON **completo**, codificado en **base64**, en una variable de entorno:

```bash
# Generar el valor:
base64 -w0 personal-dashboard-fe5f7-firebase-adminsdk-xxxxx.json

# code/.env.production  (y .env.local para probar en dev)
FCM_SERVICE_ACCOUNT_BASE64="<salida del comando anterior>"
```

Se eligió base64 en env var (en vez de un archivo montado) por consistencia con
el deploy Docker Compose y para evitar problemas con los saltos de línea del
campo `private_key`.

El backend (`lib/notifications/fcm-sender.ts`) decodifica el JSON, firma el JWT
OAuth2 (RS256, vía `jose`) y obtiene el access token. El `project_id` se lee del
propio JSON — no hay que configurarlo aparte.

Si `FCM_SERVICE_ACCOUNT_BASE64` no está definida, `isFcmConfigured()` devuelve
`false` y el envío de push se degrada silenciosamente (los endpoints REST de
token/preferences siguen funcionando).

> ⚠️ **No commitear** el JSON ni el valor base64. Va solo en `.env.production`
> (no versionado). Pasarlo al backend por un canal seguro.

---

## 7. Cron B2 — disparo de los push

El backend dispara los push desde un cron, no en tiempo real. El cliente Android
**no** necesita llamar a este endpoint — se documenta solo como referencia.

### 7.1 `POST /api/cron/notifications`

Protegido con `CRON_SECRET` (igual que `/api/cron/onchain`):

```bash
curl -X POST https://<host>/api/cron/notifications \
  -H "Authorization: Bearer $CRON_SECRET"
```

Debe agendarse **1×/día** (n8n o crontab). Es idempotente dentro del día: la
tabla `notification_logs` deduplica por `(userId, kind, entityId, sentOn)`, así
que correrlo dos veces el mismo día no reenvía nada.

**Response `200`:**

```jsonc
{
  "success": true,
  "candidates": 12,          // reminders detectados para hoy
  "sent": 9,                 // notificaciones entregadas y registradas
  "pushDelivered": 14,       // push individuales aceptados por FCM (n dispositivos)
  "skippedPref": 1,          // toggle del kind apagado
  "skippedDuplicate": 2,     // ya enviada hoy
  "skippedNoDevice": 0,      // usuario sin dispositivo con FCM token
  "invalidTokensCleared": 0, // tokens muertos limpiados de SyncDevice
  "fcmConfigured": true,
  "timestamp": "2026-05-16T12:00:00.000Z"
}
```

### 7.2 Reminders evaluados

| `kind` | Disparo |
|--------|---------|
| `BILL_DUE` | `RecurringBill` que vence en exactamente `reminderDaysBefore` días |
| `INSTALLMENT_DUE` | `InstallmentDebt` cuyo próximo pago cae en 3 días |
| `FAMILY_EVENT` | `Event` que ocurre mañana |
| `FAMILY_REMINDER` | `Reminder` (no completado) con `dueDate` hoy |

**Decisiones M4 sobre `ACHIEVEMENT_UNLOCKED` y `WATER_REMINDER`** (2026-05-20):

- **`ACHIEVEMENT_UNLOCKED`** → **server NO emite push hoy**. El engine de
  logros (`lib/achievements/triggers.ts`) crea un `UserAchievement` con
  `notified=false` y registra `AuditLog`, pero **no llama a `fcm-sender`**.
  Hasta que se cablée el dispatch en el engine, el cliente descubre nuevos
  unlocks con `GET /api/mobile/achievements` (poll al boot / refresh manual)
  y los muestra como toast, marcándolos con `PUT /achievements/{id}/notified`
  (ver [`BACKEND_API_ACHIEVEMENTS.md`](./BACKEND_API_ACHIEVEMENTS.md)).
- **`WATER_REMINDER`** → **server NO emite**. El cliente programa el
  recordatorio localmente con WorkManager (`PeriodicWorkRequest`) usando
  `water_goal.reminderIntervalHours` leído vía `GET /api/mobile/water/goal`.
  No hay cron server-side; respeta DnD del dispositivo (ver
  [`BACKEND_API_WATER.md`](./BACKEND_API_WATER.md) §6).

> **Importancia para el cliente**: el enum y el toggle existen para que el
> cliente pueda mostrar la fila en ajustes y construir notificaciones locales
> con el mismo `data.kind` del resto del stack. Pero **ningún push de estos
> dos `kind` llega vía FCM desde el backend** en la implementación actual.

Los demás `kind` de gym/nutrición (`WORKOUT_REMINDER`, `WORKOUT_STREAK_RISK`,
`MEAL_REMINDER`) existen en el enum y sus toggles ya funcionan, pero **aún no
tienen fuente de disparo**: requieren una hora configurable por usuario. Se
conectarán cuando exista esa configuración — no bloquean al cliente.

### 7.3 Flujo por candidato

Para cada reminder detectado el cron: (1) descarta si el toggle del `kind` está
apagado; (2) descarta si ya se envió hoy (`notification_logs`); (3) envía a
todos los `SyncDevice` del usuario con `fcmToken` y sin revocar; (4) limpia los
tokens que FCM reporte como muertos; (5) registra en `notification_logs`.

---

## 8. Estado de despliegue

| Item | Estado |
|------|--------|
| Migración `20260516164939_add_notifications_b1` | ✅ Aplicada en dev + prod |
| Migración `20260516170450_add_notification_log_b2` | ✅ Aplicada en dev + prod |
| Campos `SyncDevice.fcmToken` / `fcmTokenUpdatedAt` | ✅ |
| `NotificationPreference` + enum `NotificationKind` + `NotificationLog` | ✅ |
| Endpoints `/notifications/{token,preferences,test}` (B1) | ✅ Producción |
| `lib/notifications/fcm-sender.ts` (FCM HTTP v1) | ✅ Producción |
| Cron `/api/cron/notifications` + evaluadores de reminders (B2) | ✅ Producción |
| `ACHIEVEMENT_UNLOCKED` — enum + toggle | ✅ Producción (push FCM **no cableado**; cliente descubre con `GET /achievements`) |
| `WATER_REMINDER` — enum + toggle | ✅ Producción (push FCM **no aplica**; cliente programa local con WorkManager) |
| Credencial `FCM_SERVICE_ACCOUNT_BASE64` en el entorno | ✅ Aprovisionada (PR #45) |
| Agendar el cron 1×/día (n8n / crontab) | ⏳ Pendiente |
| Despliegue a staging / prod | ✅ |

**Para que el push de finance/family funcione end-to-end falta solo agendar el
cron diario (§7).** La credencial FCM ya está aprovisionada (PR #45) y los
endpoints de token + preferences están en producción desde el sprint B1.

**`ACHIEVEMENT_UNLOCKED`** queda como follow-up backend: cuando el engine
cableé el envío FCM dentro de `triggers.ts`, el cliente recibirá el push y
podrá refrescar de inmediato en vez de hacerlo en el siguiente boot. No
bloquea M4 — el flujo "unlock → toast" funciona con poll del endpoint REST.

**`WATER_REMINDER`** no requiere acción server: es 100% cliente.
