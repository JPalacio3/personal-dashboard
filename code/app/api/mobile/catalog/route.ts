import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const maxUpdated = await prisma.catalogItem.aggregate({
      where: { OR: [{ userId: null, isSystem: true }, { userId }] },
      _max: { updatedAt: true },
    })
    const basis = maxUpdated._max.updatedAt?.getTime().toString() ?? "0"
    const etag = `"${createHash("sha1").update(basis).digest("hex")}"`

    const ifNoneMatch = req.headers.get("if-none-match")
    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      })
    }

    const items = await prisma.catalogItem.findMany({
      where: { OR: [{ userId: null, isSystem: true }, { userId }] },
      orderBy: [{ catalogType: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    })

    return NextResponse.json(
      { etag, items },
      { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
    )
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
