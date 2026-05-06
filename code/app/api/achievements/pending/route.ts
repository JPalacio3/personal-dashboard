import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth/utils"
import { consumePendingUnlocks } from "@/lib/achievements/engine"

export async function GET() {
  const user = await requireAuth()
  const unlocks = await consumePendingUnlocks(user.id)
  return NextResponse.json({ unlocks }, { headers: { "Cache-Control": "no-store" } })
}
