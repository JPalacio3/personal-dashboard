import { SignJWT, jwtVerify, type JWTPayload } from "jose"

const ACCESS_AUDIENCE = "mobile-access"
const REFRESH_AUDIENCE = "mobile-refresh"
const ISSUER = "dashboard-mobile"

const ACCESS_EXPIRATION = "15m"
const REFRESH_EXPIRATION = "60d"

// Derived secret = HMAC(NEXTAUTH_SECRET || ":" || MOBILE_JWT_SALT). The salt
// guarantees a token minted here is unverifiable by NextAuth (different key)
// and vice versa — no cross-acceptance between web cookies and mobile JWTs.
function getSecret(): Uint8Array {
  const nextAuth = process.env.NEXTAUTH_SECRET
  const salt = process.env.MOBILE_JWT_SALT
  if (!nextAuth || !salt) {
    throw new Error("NEXTAUTH_SECRET y MOBILE_JWT_SALT deben estar definidos")
  }
  return new TextEncoder().encode(`${nextAuth}:${salt}`)
}

export interface MobileAccessClaims extends JWTPayload {
  userId: string
  deviceId: string
}

export interface MobileRefreshClaims extends JWTPayload {
  userId: string
  deviceId: string
  tokenFamily: string
}

export async function signMobileAccessToken(claims: {
  userId: string
  deviceId: string
}): Promise<string> {
  return new SignJWT({ userId: claims.userId, deviceId: claims.deviceId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(ACCESS_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_EXPIRATION)
    .sign(getSecret())
}

export async function signMobileRefreshToken(claims: {
  userId: string
  deviceId: string
  tokenFamily: string
}): Promise<string> {
  return new SignJWT({
    userId: claims.userId,
    deviceId: claims.deviceId,
    tokenFamily: claims.tokenFamily,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(REFRESH_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(REFRESH_EXPIRATION)
    .sign(getSecret())
}

export async function verifyMobileAccessToken(
  token: string
): Promise<MobileAccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience: ACCESS_AUDIENCE,
    })
    if (typeof payload.userId !== "string" || typeof payload.deviceId !== "string") {
      return null
    }
    return payload as MobileAccessClaims
  } catch {
    return null
  }
}

export async function verifyMobileRefreshToken(
  token: string
): Promise<MobileRefreshClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience: REFRESH_AUDIENCE,
    })
    if (
      typeof payload.userId !== "string" ||
      typeof payload.deviceId !== "string" ||
      typeof payload.tokenFamily !== "string"
    ) {
      return null
    }
    return payload as MobileRefreshClaims
  } catch {
    return null
  }
}

export const MOBILE_JWT_CONSTANTS = {
  ACCESS_AUDIENCE,
  REFRESH_AUDIENCE,
  ISSUER,
  ACCESS_EXPIRATION,
  REFRESH_EXPIRATION,
  ACCESS_EXPIRATION_MS: 15 * 60 * 1000,
  REFRESH_EXPIRATION_MS: 60 * 24 * 60 * 60 * 1000,
}
