import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async () => {
    const rows = await prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { code: "asc" }],
    })

    const maxUpdated = rows.reduce(
      (max, r) => Math.max(max, r.updatedAt.getTime()),
      0
    )
    const basis = `${maxUpdated}:${rows.length}`
    const etag = `"${createHash("sha1").update(basis).digest("hex")}"`

    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      })
    }

    const items = rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      category: r.category,
      icon: r.icon,
      threshold: r.threshold,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
    }))

    return NextResponse.json(
      { etag, items },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
