import { NextResponse } from "next/server"
import { auth } from "@/lib/auth/config"
import { projectCashFlow } from "@/lib/finance/cashflow"

export async function GET(request: Request) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const fromParam = searchParams.get("from")
    const toParam = searchParams.get("to")

    if (!fromParam || !toParam) {
      return NextResponse.json(
        { error: "Missing required query params 'from' and 'to' (YYYY-MM-DD)" },
        { status: 400 },
      )
    }

    const from = new Date(fromParam)
    const to = new Date(toParam)

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 })
    }
    if (from > to) {
      return NextResponse.json({ error: "'from' must be <= 'to'" }, { status: 400 })
    }

    const projection = await projectCashFlow(session.user.id, from, to)
    return NextResponse.json(projection)
  } catch (error) {
    console.error("Error projecting cash flow:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
