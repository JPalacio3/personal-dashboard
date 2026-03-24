/**
 * DeFiLlama Price API client
 * Free, no API key required
 * Docs: https://defillama.com/docs/api
 */

const BASE_URL = "https://coins.llama.fi"
const BATCH_SIZE = 30 // Max tokens per request
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

interface DefiLlamaPriceResponse {
  coins: Record<
    string,
    {
      price: number
      symbol: string
      decimals: number
      timestamp: number
      confidence: number
    }
  >
}

// Simple in-memory cache
let priceCache: { data: Map<string, number>; timestamp: number } | null = null

/**
 * Fetch current USD prices for a list of token contract addresses.
 * Returns Map<address (lowercase), priceUSD>.
 * Gracefully returns empty Map on failure.
 */
export async function fetchCurrentPrices(
  tokenAddresses: string[],
  chain: string = "arbitrum"
): Promise<Map<string, number>> {
  if (tokenAddresses.length === 0) return new Map()

  // Check cache
  if (priceCache && Date.now() - priceCache.timestamp < CACHE_TTL_MS) {
    const allCached = tokenAddresses.every((addr) =>
      priceCache!.data.has(addr.toLowerCase())
    )
    if (allCached) return priceCache.data
  }

  const priceMap = new Map<string, number>()
  const uniqueAddresses = [...new Set(tokenAddresses.map((a) => a.toLowerCase()))]

  // Batch requests
  for (let i = 0; i < uniqueAddresses.length; i += BATCH_SIZE) {
    const batch = uniqueAddresses.slice(i, i + BATCH_SIZE)
    const coins = batch.map((addr) => `${chain}:${addr}`).join(",")

    try {
      const response = await fetch(`${BASE_URL}/prices/current/${coins}`, {
        next: { revalidate: 300 }, // Next.js cache: 5 min
      })

      if (!response.ok) {
        console.warn(`[DeFiLlama] HTTP ${response.status} for batch ${i}`)
        continue
      }

      const data: DefiLlamaPriceResponse = await response.json()

      for (const [key, info] of Object.entries(data.coins)) {
        // key format: "arbitrum:0xABC..."
        const address = key.split(":")[1]?.toLowerCase()
        if (address && info.price > 0) {
          priceMap.set(address, info.price)
        }
      }
    } catch (error) {
      console.warn("[DeFiLlama] Fetch error:", error)
      // Continue with next batch, don't fail entirely
    }
  }

  // Update cache (merge with existing)
  if (priceCache && Date.now() - priceCache.timestamp < CACHE_TTL_MS) {
    for (const [k, v] of priceMap) {
      priceCache.data.set(k, v)
    }
  } else {
    priceCache = { data: priceMap, timestamp: Date.now() }
  }

  return priceMap
}
