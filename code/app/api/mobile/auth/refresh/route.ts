import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/db/prisma"
import {
  signMobileAccessToken,
  signMobileRefreshToken,
  verifyMobileRefreshToken,
  MOBILE_JWT_CONSTANTS,
} from "@/lib/auth/mobile-jwt"
import { MobileRefreshRequest } from "@/lib/validations/mobile-auth"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const parsed = MobileRefreshRequest.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
  const { refreshToken } = parsed.data

  const claims = await verifyMobileRefreshToken(refreshToken)
  if (!claims) {
    return NextResponse.json({ error: "Invalid refresh token" }, { status: 401 })
  }

  const device = await prisma.syncDevice.findUnique({
    where: { id: claims.deviceId },
    select: { userId: true, currentTokenFamily: true, revokedAt: true },
  })
  if (!device || device.revokedAt || device.userId !== claims.userId) {
    return NextResponse.json({ error: "Device not found or revoked" }, { status: 401 })
  }

  // Reuse detection: stale refresh token → revoke whole device session.
  if (claims.tokenFamily !== device.currentTokenFamily) {
    await prisma.syncDevice.update({
      where: { id: claims.deviceId },
      data: { revokedAt: new Date(), currentTokenFamily: null },
    })
    return NextResponse.json(
      { error: "Refresh token reuse detected. Please log in again." },
      { status: 401 }
    )
  }

  const newFamily = randomUUID()
  await prisma.syncDevice.update({
    where: { id: claims.deviceId },
    data: { currentTokenFamily: newFamily },
  })

  const [accessToken, newRefreshToken] = await Promise.all([
    signMobileAccessToken({ userId: claims.userId, deviceId: claims.deviceId }),
    signMobileRefreshToken({
      userId: claims.userId,
      deviceId: claims.deviceId,
      tokenFamily: newFamily,
    }),
  ])

  return NextResponse.json({
    accessToken,
    refreshToken: newRefreshToken,
    accessTokenExpiresAt: Date.now() + MOBILE_JWT_CONSTANTS.ACCESS_EXPIRATION_MS,
    refreshTokenExpiresAt: Date.now() + MOBILE_JWT_CONSTANTS.REFRESH_EXPIRATION_MS,
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
