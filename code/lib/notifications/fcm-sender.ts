import { SignJWT, importPKCS8 } from "jose"
import type { NotificationKind } from "@prisma/client"

/**
 * Cliente FCM HTTP v1 (https://firebase.google.com/docs/cloud-messaging/migrate-v1).
 *
 * No usa el SDK de firebase-admin ni google-auth-library: el flujo OAuth2 de
 * service account es un único JWT RS256 + un POST, y `jose` (ya presente para
 * los tokens mobile) cubre la firma sin añadir dependencias.
 *
 * Credencial: variable de entorno `FCM_SERVICE_ACCOUNT_BASE64` con el JSON de
 * la cuenta de servicio del proyecto Firebase, codificado en base64.
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token"
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"

interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
  token_uri?: string
}

interface CachedToken {
  accessToken: string
  expiresAt: number // epoch ms
}

let cachedSA: ServiceAccount | null = null
let cachedToken: CachedToken | null = null

function getServiceAccount(): ServiceAccount {
  if (cachedSA) return cachedSA
  const b64 = process.env.FCM_SERVICE_ACCOUNT_BASE64
  if (!b64) {
    throw new Error("FCM_SERVICE_ACCOUNT_BASE64 no está definida")
  }
  let parsed: ServiceAccount
  try {
    parsed = JSON.parse(Buffer.from(b64, "base64").toString("utf-8"))
  } catch {
    throw new Error("FCM_SERVICE_ACCOUNT_BASE64 no es un JSON base64 válido")
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error("Service account incompleta (project_id/client_email/private_key)")
  }
  cachedSA = parsed
  return parsed
}

/** Devuelve un OAuth2 access token válido, reusando el cacheado si no expiró. */
async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Date.now()
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.accessToken
  }

  const key = await importPKCS8(sa.private_key, "RS256")
  const assertion = await new SignJWT({ scope: FCM_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(sa.token_uri ?? TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key)

  const res = await fetch(sa.token_uri ?? TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  })
  if (!res.ok) {
    throw new Error(`OAuth2 token request falló: ${res.status} ${await res.text()}`)
  }
  const json = (await res.json()) as { access_token: string; expires_in: number }
  cachedToken = {
    accessToken: json.access_token,
    expiresAt: now + json.expires_in * 1000,
  }
  return json.access_token
}

/** Módulo de destino del deeplink — determina qué pantalla abre la app. */
export type NotificationModule = "gym" | "nutrition" | "finance" | "family"

export interface PushMessage {
  /** FCM registration token del dispositivo destino (SyncDevice.fcmToken). */
  fcmToken: string
  kind: NotificationKind
  module: NotificationModule
  /** id de la entidad relacionada (workout, meal, bill, event…). */
  entityId: string
  title: string
  body: string
  /** Deeplink explícito; si se omite se deriva como `pdash://<module>/<entityId>`. */
  deeplink?: string
}

export type SendPushResult =
  | { ok: true; messageId: string }
  | { ok: false; status: number; error: string; tokenInvalid: boolean }

/**
 * Envía un push **data-only** vía FCM HTTP v1. Sin bloque `notification`: la
 * app procesa siempre el mensaje y construye la notificación ella misma, lo
 * que mantiene los deeplinks funcionando en background y con la app cerrada.
 *
 * `tokenInvalid: true` indica que el `fcmToken` ya no es válido (UNREGISTERED /
 * INVALID_ARGUMENT) — el llamante debe limpiar `SyncDevice.fcmToken`.
 */
export async function sendPush(msg: PushMessage): Promise<SendPushResult> {
  const sa = getServiceAccount()
  const accessToken = await getAccessToken(sa)

  const payload = {
    message: {
      token: msg.fcmToken,
      android: { priority: "high" as const },
      // data-only: todos los valores deben ser strings (requisito de FCM).
      data: {
        kind: msg.kind,
        module: msg.module,
        entityId: msg.entityId,
        title: msg.title,
        body: msg.body,
        deeplink: msg.deeplink ?? `pdash://${msg.module}/${msg.entityId}`,
      },
    },
  }

  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  )

  if (res.ok) {
    const json = (await res.json()) as { name: string }
    return { ok: true, messageId: json.name }
  }

  const errorText = await res.text()
  // FCM v1 marca tokens muertos con estos códigos.
  const tokenInvalid =
    res.status === 404 ||
    errorText.includes("UNREGISTERED") ||
    errorText.includes("INVALID_ARGUMENT")
  return { ok: false, status: res.status, error: errorText, tokenInvalid }
}

/** True si FCM está configurado (la credencial existe). Útil para degradar. */
export function isFcmConfigured(): boolean {
  return Boolean(process.env.FCM_SERVICE_ACCOUNT_BASE64)
}
