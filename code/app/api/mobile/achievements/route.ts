import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const rows = await prisma.userAchievement.findMany({
      where: { userId },
      orderBy: [{ unlockedAt: "desc" }, { id: "asc" }],
    })

    // UserAchievement no tiene updatedAt — usamos max(unlockedAt) + count
    // como base del ETag. Si el server marca notified=true vía cron, el
    // count cambia (no, no cambia) — pero el PUT ack lo hace el cliente,
    // así que basta con (unlockedAt, count) para invalidar cuando aparecen
    // nuevos unlocks.
    const maxUnlocked = rows.reduce(
      (max, r) => Math.max(max, r.unlockedAt.getTime()),
      0
    )
    const basis = `${maxUnlocked}:${rows.length}`
    const etag = `"${createHash("sha1").update(basis).digest("hex")}"`

    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": "private, no-cache" },
      })
    }

    const items = rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      achievementId: r.achievementId,
      unlockedAt: r.unlockedAt.toISOString(),
      progress: r.progress,
      metadata: r.metadata ?? null,
      notified: r.notified,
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
