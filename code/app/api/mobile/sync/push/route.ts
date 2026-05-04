import { NextRequest, NextResponse } from "next/server"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { handlePush } from "@/lib/sync/push-handler"
import { SyncPushRequest } from "@/lib/validations/mobile-sync"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    const body = await req.json().catch(() => null)
    const parsed = SyncPushRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    if (parsed.data.deviceId !== deviceId) {
      return NextResponse.json({ error: "Device mismatch" }, { status: 403 })
    }
    const result = await handlePush(userId, deviceId, parsed.data)
    return NextResponse.json(result)
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
