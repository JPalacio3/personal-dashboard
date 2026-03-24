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

// --- Historical prices ---

// Known stablecoins on Arbitrum (address lowercase → price USD)
const STABLECOIN_ADDRESSES = new Map<string, number>([
  ["0xaf88d065e77c8cc2239327c5edb3a432268e5831", 1.0], // USDC
  ["0xff970a61a04b1ca14834a43f5de4533ebddb5cc8", 1.0], // USDC.e (bridged)
  ["0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", 1.0], // USDT
  ["0xda10009cbd5d07dd0cecc66161fc93d7c9000da1", 1.0], // DAI
])

const HISTORICAL_BATCH_SIZE = 15 // Smaller batches for historical endpoint
const HISTORICAL_DELAY_MS = 250 // Delay between requests

// In-memory cache for historical prices (they don't change)
const historicalCache = new Map<string, number>()

interface HistoricalPriceRequest {
  tokenAddress: string
  timestamp: number // UNIX seconds
}

/**
 * Fetch historical USD prices for tokens at specific timestamps.
 * Returns Map<"address:timestamp", priceUSD>.
 * Uses DeFiLlama /prices/historical/{timestamp}/{coins} endpoint.
 */
export async function fetchHistoricalPrices(
  requests: HistoricalPriceRequest[],
  chain: string = "arbitrum"
): Promise<Map<string, number>> {
  const result = new Map<string, number>()
  if (requests.length === 0) return result

  // Separate stablecoins (instant) from tokens that need API calls
  const apiRequests: HistoricalPriceRequest[] = []

  for (const req of requests) {
    const addr = req.tokenAddress.toLowerCase()
    const key = `${addr}:${req.timestamp}`

    // Check stablecoin
    const stablePrice = STABLECOIN_ADDRESSES.get(addr)
    if (stablePrice != null) {
      result.set(key, stablePrice)
      continue
    }

    // Check cache
    const cached = historicalCache.get(key)
    if (cached != null) {
      result.set(key, cached)
      continue
    }

    apiRequests.push(req)
  }

  if (apiRequests.length === 0) return result

  // Group by timestamp (round to nearest 60s) to batch requests
  const byTimestamp = new Map<number, string[]>()
  const addrToOrigTimestamp = new Map<string, number>() // track original ts per addr

  for (const req of apiRequests) {
    const roundedTs = Math.round(req.timestamp / 60) * 60
    const addr = req.tokenAddress.toLowerCase()

    if (!byTimestamp.has(roundedTs)) {
      byTimestamp.set(roundedTs, [])
    }
    byTimestamp.get(roundedTs)!.push(addr)
    addrToOrigTimestamp.set(`${addr}:${roundedTs}`, req.timestamp)
  }

  // Fetch from DeFiLlama grouped by timestamp
  for (const [timestamp, addresses] of byTimestamp) {
    const uniqueAddrs = [...new Set(addresses)]

    for (let i = 0; i < uniqueAddrs.length; i += HISTORICAL_BATCH_SIZE) {
      const batch = uniqueAddrs.slice(i, i + HISTORICAL_BATCH_SIZE)
      const coins = batch.map((addr) => `${chain}:${addr}`).join(",")

      try {
        const response = await fetch(
          `${BASE_URL}/prices/historical/${timestamp}/${coins}`,
          { cache: "force-cache" }
        )

        if (!response.ok) {
          console.warn(`[DeFiLlama] Historical HTTP ${response.status} for ts=${timestamp}`)
          continue
        }

        const data: DefiLlamaPriceResponse = await response.json()

        for (const [coinKey, info] of Object.entries(data.coins)) {
          const address = coinKey.split(":")[1]?.toLowerCase()
          if (address && info.price > 0) {
            // Find original timestamp for this address
            const origTs = addrToOrigTimestamp.get(`${address}:${timestamp}`)
            if (origTs != null) {
              const key = `${address}:${origTs}`
              result.set(key, info.price)
              historicalCache.set(key, info.price)
            }
          }
        }
      } catch (error) {
        console.warn(`[DeFiLlama] Historical fetch error for ts=${timestamp}:`, error)
      }

      // Rate limit
      if (i + HISTORICAL_BATCH_SIZE < uniqueAddrs.length) {
        await new Promise((r) => setTimeout(r, HISTORICAL_DELAY_MS))
      }
    }

    // Delay between different timestamps
    await new Promise((r) => setTimeout(r, HISTORICAL_DELAY_MS))
  }

  console.log(
    `[DeFiLlama] Historical prices: ${result.size} resolved out of ${requests.length} requested`
  )

  return result
}
