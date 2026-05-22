import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db/prisma"
import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async ({ userId }) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        image: true,
        // Campos de salud del perfil — el cliente los rehidrata en cada login/
        // refresh para que sobrevivan a "borrar cache" (antes eran local-puro).
        maxHeartRate: true,
        restingHeartRate: true,
        heightCm: true,
        targetWeightKg: true,
      },
    })
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return NextResponse.json({ user })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
