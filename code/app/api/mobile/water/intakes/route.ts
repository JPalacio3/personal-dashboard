import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import {
  CreateWaterIntakeRequest,
  ListWaterIntakesQuery,
} from "@/lib/validations/mobile-water"

function startOfUtcDay(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00.000Z`)
}

function endOfUtcDay(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T23:59:59.999Z`)
}

function dtoOf(row: {
  id: string
  userId: string
  date: Date
  amountMl: number
  source: string | null
  createdAt: Date
}) {
  return {
    id: row.id,
    userId: row.userId,
    date: row.date.toISOString().slice(0, 10),
    amountMl: row.amountMl,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
  }
}

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const { searchParams } = new URL(req.url)
    const parsed = ListWaterIntakesQuery.safeParse({
      date: searchParams.get("date") ?? undefined,
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { date, from, to } = parsed.data
    const where = {
      userId,
      date: date
        ? { gte: startOfUtcDay(date), lte: endOfUtcDay(date) }
        : { gte: startOfUtcDay(from!), lte: endOfUtcDay(to!) },
    }

    const rows = await prisma.waterIntake.findMany({
      where,
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    })

    const maxCreated = rows.reduce(
      (max, r) => Math.max(max, r.createdAt.getTime()),
      0
    )
    const basis = `${maxCreated}:${rows.length}`
    const etag = `"${createHash("sha1").update(basis).digest("hex")}"`

    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      })
    }

    return NextResponse.json(
      { etag, items: rows.map(dtoOf) },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}

export async function POST(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const body = await req.json().catch(() => null)
    const parsed = CreateWaterIntakeRequest.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const created = await prisma.waterIntake.create({
      data: {
        userId,
        date: startOfUtcDay(parsed.data.date),
        amountMl: parsed.data.amountMl,
        source: parsed.data.source ?? null,
      },
    })

    return NextResponse.json({ item: dtoOf(created) }, { status: 201 })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
