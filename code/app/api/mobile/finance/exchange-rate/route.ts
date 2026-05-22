/**
 * GET /api/mobile/finance/exchange-rate
 *
 * Wrapper móvil (Bearer JWT) de `GET /api/finance/exchange-rate`. Devuelve el
 * tipo de cambio USD→MXN actual (cacheado 1h en memoria; fallback 17.5 si la
 * API externa falla). El cliente lo usa en vez del fallback fijo de M1.
 *
 * Respuesta: { rate: number, currency: "MXN", base: "USD" }
 */

import { NextRequest, NextResponse } from "next/server"

import { handleMobileAuth } from "@/lib/auth/mobile-middleware"
import { mobileCorsPreflight } from "@/lib/http/mobile-cors"
import { getUSDtoMXNRate } from "@/lib/finance/exchange-rate"

export async function GET(req: NextRequest) {
  return handleMobileAuth(req, async () => {
    const rate = await getUSDtoMXNRate()
    return NextResponse.json({ rate, currency: "MXN", base: "USD" })
  })
}

export function OPTIONS() {
  return mobileCorsPreflight()
}
