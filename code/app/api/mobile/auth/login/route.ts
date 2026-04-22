import { NextRequest, NextResponse } from "next/server"
import { compare } from "bcryptjs"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/db/prisma"
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  MOBILE_JWT_CONSTANTS,
} from "@/lib/auth/mobile-jwt"
import { MobileLoginRequest } from "@/lib/validations/mobile-auth"
import { createAuditLog } from "@/lib/audit/logger"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const parsed = MobileLoginRequest.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    )
  }
  const { email, password, deviceId, deviceName, platform, appVersion, userAgent } = parsed.data

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      password: true,
      name: true,
      role: true,
      emailVerified: true,
    },
  })
  if (!user || !user.password) {
    await createAuditLog({
      action: "LOGIN_FAILED",
      metadata: { source: "mobile", reason: "user_not_found", email, platform, appVersion },
    })
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }

  const ok = await compare(password, user.password)
  if (!ok) {
    await createAuditLog({
      userId: user.id,
      action: "LOGIN_FAILED",
      metadata: { source: "mobile", reason: "invalid_password", email, platform, appVersion },
    })
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
  }

  if (process.env.NODE_ENV === "production" && !user.emailVerified) {
    await createAuditLog({
      userId: user.id,
      action: "LOGIN_FAILED",
      metadata: { source: "mobile", reason: "email_not_verified", email, platform, appVersion },
    })
    return NextResponse.json({ error: "Email not verified" }, { status: 403 })
  }

  const tokenFamily = randomUUID()
  const now = new Date()

  const device = await prisma.syncDevice.upsert({
    where: { id: deviceId },
    create: {
      id: deviceId,
      userId: user.id,
      platform,
      deviceName: deviceName ?? null,
      appVersion,
      userAgent: userAgent ?? null,
      currentTokenFamily: tokenFamily,
      lastLoginAt: now,
    },
    update: {
      userId: user.id,
      platform,
      deviceName: deviceName ?? null,
      appVersion,
      userAgent: userAgent ?? null,
      currentTokenFamily: tokenFamily,
      lastLoginAt: now,
      revokedAt: null,
    },
  })

  const [accessToken, refreshToken] = await Promise.all([
    signMobileAccessToken({ userId: user.id, deviceId: device.id }),
    signMobileRefreshToken({ userId: user.id, deviceId: device.id, tokenFamily }),
  ])

  const accessTokenExpiresAt = Date.now() + MOBILE_JWT_CONSTANTS.ACCESS_EXPIRATION_MS
  const refreshTokenExpiresAt = Date.now() + MOBILE_JWT_CONSTANTS.REFRESH_EXPIRATION_MS

  await createAuditLog({
    userId: user.id,
    action: "LOGIN",
    metadata: { source: "mobile", deviceId: device.id, platform, appVersion },
  })

  return NextResponse.json({
    accessToken,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    device: { id: device.id, registeredAt: device.createdAt.getTime() },
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
