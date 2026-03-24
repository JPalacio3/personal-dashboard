import { prisma } from "@/lib/db/prisma"
import { fetchHistoricalPrices } from "./defillama-client"
import type { ParsedTransaction } from "./parser"

/**
 * Enrich parsed transactions with historical USD prices from DeFiLlama.
 * Used during sync for NEW transactions before they are stored in DB.
 * Only enriches transactions that have token addresses but no prices.
 */
export async function enrichTransactionPrices(
  transactions: ParsedTransaction[]
): Promise<ParsedTransaction[]> {
  // Collect all (address, timestamp) pairs that need prices
  const priceRequests: Array<{ tokenAddress: string; timestamp: number }> = []

  for (const tx of transactions) {
    const ts = Math.floor(tx.timestamp.getTime() / 1000)

    if (tx.tokenSoldAddress && tx.tokenSoldPriceUSD == null) {
      priceRequests.push({ tokenAddress: tx.tokenSoldAddress, timestamp: ts })
    }
    if (tx.tokenBoughtAddress && tx.tokenBoughtPriceUSD == null) {
      priceRequests.push({ tokenAddress: tx.tokenBoughtAddress, timestamp: ts })
    }
  }

  if (priceRequests.length === 0) return transactions

  console.log(`[PriceEnricher] Fetching historical prices for ${priceRequests.length} token/timestamp pairs`)

  const prices = await fetchHistoricalPrices(priceRequests)

  // Apply prices to transactions
  let enrichedCount = 0
  const enriched = transactions.map((tx) => {
    const ts = Math.floor(tx.timestamp.getTime() / 1000)
    let modified = false

    let soldPrice = tx.tokenSoldPriceUSD
    if (tx.tokenSoldAddress && soldPrice == null) {
      const key = `${tx.tokenSoldAddress.toLowerCase()}:${ts}`
      const price = prices.get(key)
      if (price != null) {
        soldPrice = price
        modified = true
      }
    }

    let boughtPrice = tx.tokenBoughtPriceUSD
    if (tx.tokenBoughtAddress && boughtPrice == null) {
      const key = `${tx.tokenBoughtAddress.toLowerCase()}:${ts}`
      const price = prices.get(key)
      if (price != null) {
        boughtPrice = price
        modified = true
      }
    }

    if (modified) enrichedCount++

    return modified
      ? { ...tx, tokenSoldPriceUSD: soldPrice, tokenBoughtPriceUSD: boughtPrice }
      : tx
  })

  console.log(`[PriceEnricher] Enriched ${enrichedCount}/${transactions.length} transactions with historical prices`)

  return enriched
}

/**
 * Re-enrich existing transactions in DB that have null prices.
 * Used for wallets that were synced before price enrichment was available.
 */
export async function enrichExistingTransactions(
  walletId: string
): Promise<{ enriched: number; failed: number }> {
  // Find transactions with missing prices (only CVT/ARB — HL already has prices)
  const txsWithoutPrices = await prisma.onchainTransaction.findMany({
    where: {
      walletId,
      dataSource: { in: ["COVALENT", "ARBISCAN"] },
      OR: [
        { tokenSoldAddress: { not: null }, tokenSoldPriceUSD: null },
        { tokenBoughtAddress: { not: null }, tokenBoughtPriceUSD: null },
      ],
    },
    select: {
      id: true,
      timestamp: true,
      tokenSoldAddress: true,
      tokenSoldPriceUSD: true,
      tokenBoughtAddress: true,
      tokenBoughtPriceUSD: true,
    },
  })

  if (txsWithoutPrices.length === 0) {
    console.log(`[PriceEnricher] No transactions need price enrichment for wallet ${walletId}`)
    return { enriched: 0, failed: 0 }
  }

  console.log(`[PriceEnricher] Found ${txsWithoutPrices.length} transactions needing prices for wallet ${walletId}`)

  // Collect price requests
  const priceRequests: Array<{ tokenAddress: string; timestamp: number }> = []

  for (const tx of txsWithoutPrices) {
    const ts = Math.floor(tx.timestamp.getTime() / 1000)

    if (tx.tokenSoldAddress && tx.tokenSoldPriceUSD == null) {
      priceRequests.push({ tokenAddress: tx.tokenSoldAddress, timestamp: ts })
    }
    if (tx.tokenBoughtAddress && tx.tokenBoughtPriceUSD == null) {
      priceRequests.push({ tokenAddress: tx.tokenBoughtAddress, timestamp: ts })
    }
  }

  const prices = await fetchHistoricalPrices(priceRequests)

  let enriched = 0
  let failed = 0

  for (const tx of txsWithoutPrices) {
    const ts = Math.floor(tx.timestamp.getTime() / 1000)
    const updates: { tokenSoldPriceUSD?: number; tokenBoughtPriceUSD?: number } = {}

    if (tx.tokenSoldAddress && tx.tokenSoldPriceUSD == null) {
      const key = `${tx.tokenSoldAddress.toLowerCase()}:${ts}`
      const price = prices.get(key)
      if (price != null) updates.tokenSoldPriceUSD = price
    }

    if (tx.tokenBoughtAddress && tx.tokenBoughtPriceUSD == null) {
      const key = `${tx.tokenBoughtAddress.toLowerCase()}:${ts}`
      const price = prices.get(key)
      if (price != null) updates.tokenBoughtPriceUSD = price
    }

    if (Object.keys(updates).length > 0) {
      try {
        await prisma.onchainTransaction.update({
          where: { id: tx.id },
          data: updates,
        })
        enriched++
      } catch (error) {
        console.warn(`[PriceEnricher] Failed to update tx ${tx.id}:`, error)
        failed++
      }
    } else {
      failed++ // DeFiLlama didn't have a price for this token/timestamp
    }
  }

  console.log(`[PriceEnricher] Enriched ${enriched}/${txsWithoutPrices.length} existing transactions (${failed} without price data)`)

  return { enriched, failed }
}
