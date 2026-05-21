import { NextRequest, NextResponse } from "next/server"
import { createHash } from "crypto"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { DIET_PLANS_CATALOG } from "@/lib/nutrition/diet-plans-catalog"

// Catálogo estático derivado del enum DietPlan. El ETag se calcula del
// contenido serializado; cualquier cambio en la constante invalida cache.
const SERIALIZED = JSON.stringify(DIET_PLANS_CATALOG)
const ETAG = `"${createHash("sha1").update(SERIALIZED).digest("hex")}"`

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async () => {
    if (req.headers.get("if-none-match") === ETAG) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: ETAG, "Cache-Control": "private, no-cache" },
      })
    }

    return NextResponse.json(
      { etag: ETAG, items: DIET_PLANS_CATALOG },
      { headers: { ETag: ETAG, "Cache-Control": "private, no-cache" } }
    )
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
