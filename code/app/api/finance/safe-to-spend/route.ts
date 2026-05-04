import { NextResponse } from "next/server"
import { auth } from "@/lib/auth/config"
import { computeSafeToSpend } from "@/lib/finance/safe-to-spend"

export async function GET() {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const result = await computeSafeToSpend(session.user.id)
    return NextResponse.json(result)
  } catch (error) {
    console.error("Error computing safe-to-spend:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
