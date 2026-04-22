import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { verifyMobileAccessToken, type MobileAccessClaims } from "./mobile-jwt"
import { UnauthorizedError } from "./errors"

export interface MobileAuthContext {
  userId: string
  deviceId: string
  claims: MobileAccessClaims
}

function extractBearer(req: NextRequest): string | null {
  const header = req.headers.get("authorization") ?? req.headers.get("Authorization")
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

export async function requireMobileAuth(req: NextRequest): Promise<MobileAuthContext> {
  const token = extractBearer(req)
  if (!token) {
    throw new UnauthorizedError("Missing bearer token")
  }

  const claims = await verifyMobileAccessToken(token)
  if (!claims) {
    throw new UnauthorizedError("Invalid or expired access token")
  }

  const device = await prisma.syncDevice.findUnique({
    where: { id: claims.deviceId },
    select: { id: true, userId: true, revokedAt: true },
  })

  if (!device || device.userId !== claims.userId) {
    throw new UnauthorizedError("Unknown device")
  }
  if (device.revokedAt) {
    throw new UnauthorizedError("Device revoked")
  }

  return { userId: claims.userId, deviceId: claims.deviceId, claims }
}

export async function handleMobileAuth<T>(
  req: NextRequest,
  handler: (ctx: MobileAuthContext) => Promise<T>
): Promise<T | NextResponse> {
  try {
    const ctx = await requireMobileAuth(req)
    return await handler(ctx)
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json(
        { error: "unauthorized", message: err.message },
        { status: 401 }
      )
    }
    throw err
  }
}
