import { NextRequest, NextResponse } from "next/server"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { handlePull } from "@/lib/sync/pull-handler"
import { SyncPullRequest } from "@/lib/validations/mobile-sync"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId, deviceId }) => {
    const body = await req.json().catch(() => null)
    const parsed = SyncPullRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }
    if (parsed.data.deviceId !== deviceId) {
      return NextResponse.json({ error: "Device mismatch" }, { status: 403 })
    }
    const result = await handlePull(userId, parsed.data)
    return NextResponse.json(result)
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
