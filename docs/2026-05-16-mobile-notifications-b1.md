# B1 + B2 — Notifications genérico (push FCM): implementación

**Fecha:** 2026-05-16
**Branch:** `feature/mobile-notifications-b1`
**Contexto:** el cliente Android va a integrar push notifications con Firebase
Cloud Messaging (proyecto `personal-dashboard-fe5f7`). El módulo B1 del plan de
integración mobile estaba pendiente.

## Problema

El plan (`docs/2026-05-13-mobile-integration-plan.md`) proponía un modelo
`PushSubscription` con forma de **Web Push** (`endpoint` + `keys.p256dh` +
`keys.auth`). Un cliente Android nativo con FCM no tiene esa estructura — solo un
*registration token* (un string). El diseño original no era implementable para
mobile.

## Decisiones de diseño

1. **FCM token en `SyncDevice`, sin tabla `PushSubscription`.** El backend ya
   tenía `SyncDevice` (registro de dispositivos mobile, creado en login,
   revocado en logout). El token es una credencial por dispositivo → campo
   `fcmToken` en ese modelo. 1 dispositivo = 1 token; el logout ya lo excluye
   del push vía `revokedAt`. No se creó la tabla Web Push.

2. **Preferencias por REST dedicado, no por sync.** `NotificationPreference` es
   config de baja cardinalidad (9 filas/usuario) sin necesidad de tombstones ni
   conflict resolution → endpoints REST con ETag, igual que `/catalog` y
   `BACKEND_API_FINANCE.md`.

3. **Push data-only.** Mensajes FCM sin bloque `notification`: la app procesa
   siempre el mensaje → deeplinks funcionan en background y app cerrada.

4. **FCM HTTP v1 sin dependencias nuevas.** El flujo OAuth2 de service account
   se resuelve con `jose` (ya presente para los JWT mobile) — no se añadió
   `firebase-admin` ni `google-auth-library`.

## Cambios

| Archivo | Cambio |
|---------|--------|
| `prisma/schema.prisma` | `SyncDevice.fcmToken` / `fcmTokenUpdatedAt`; enum `NotificationKind` (9 valores); modelo `NotificationPreference`; relación en `User` |
| `prisma/migrations/20260516164939_add_notifications_b1/` | Migración creada y aplicada en dev |
| `lib/validations/mobile-notifications.ts` | Schemas Zod: token + preferences |
| `app/api/mobile/notifications/token/route.ts` | `PUT` (registrar/rotar), `DELETE` (quitar), `OPTIONS` |
| `app/api/mobile/notifications/preferences/route.ts` | `GET` (ETag/304), `PUT` (upsert), `OPTIONS` |
| `lib/notifications/fcm-sender.ts` | Cliente FCM HTTP v1 (`sendPush`, `isFcmConfigured`) |
| `docs/mobile/BACKEND_API_NOTIFICATIONS.md` | Contrato para el cliente Android |

## B2 — Cron de reminders multi-módulo

Cron que evalúa qué notificar, filtra por preferencias y dispara los push.

| Archivo | Cambio |
|---------|--------|
| `prisma/schema.prisma` | Modelo `NotificationLog` (dedup diario `@@unique([userId,kind,entityId,sentOn])`) |
| `prisma/migrations/20260516170450_add_notification_log_b2/` | Migración aplicada en dev |
| `lib/notifications/reminders.ts` | Evaluadores `BILL_DUE`, `INSTALLMENT_DUE`, `FAMILY_EVENT`, `FAMILY_REMINDER` |
| `lib/notifications/dispatch.ts` | `runReminderDispatch()` — prefs + dedup + dispositivos + envío |
| `app/api/cron/notifications/route.ts` | `POST` protegido con `CRON_SECRET`, 1×/día |

Decisiones B2:

- **Dedup vía `NotificationLog`**, no estado en la entidad: el unique
  `(userId,kind,entityId,sentOn)` hace el cron idempotente dentro del día.
- **Solo los 4 kinds con fecha de disparo derivable** de un modelo de datos.
  Los kinds de gym/nutrición quedan en el enum y con toggle funcional, pero sin
  fuente de disparo hasta que exista una hora configurable por usuario.
- Reutiliza `getNextDueDate()` / `getNextInstallmentDate()` de `lib/finance/`.
- Tokens muertos (FCM `UNREGISTERED`/`INVALID_ARGUMENT`) → se limpia
  `SyncDevice.fcmToken`.

## Verificación

- `npx tsc --noEmit` → sin errores.
- `npm run lint` → limpio.
- `npm run build` → exit 0; rutas `/api/mobile/notifications/{token,preferences}`
  y `/api/cron/notifications` presentes en el output.

## Pendiente (solo configuración, no código)

- **Aprovisionar `FCM_SERVICE_ACCOUNT_BASE64`** en `.env.production` — el JSON
  de service account de Firebase en base64 (ver §6 del contrato).
- **Agendar el cron** `POST /api/cron/notifications` 1×/día (n8n o crontab).
- `migrate deploy` en staging/prod tras el merge.
