import { NextResponse } from "next/server"

/**
 * CORS preflight handler para las rutas bajo /api/mobile/*.
 * Los headers CORS reales se inyectan globalmente vía next.config.ts#headers(),
 * pero Next.js necesita un handler OPTIONS explícito para no responder 405.
 */
export function mobileCorsPreflight(): NextResponse {
  return new NextResponse(null, { status: 204 })
}
