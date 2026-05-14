/**
 * Financial Account utility functions
 */

import { prisma } from "@/lib/db/prisma"
import { getUSDtoMXNRate } from "@/lib/finance/exchange-rate"

export interface AccountBalanceBreakdown {
  total: number // total en MXN (suma final mostrada al usuario)
  totalMXN: number // subtotal nativo MXN
  totalUSD: number // subtotal nativo USD (sin convertir)
  totalUSDConverted: number // USD ya convertidos a MXN
  exchangeRate: number // USD→MXN aplicado (incluso si no hay cuentas USD)
  accountCount: number
  currency: "MXN"
  unknownCurrencies: string[] // currencies excluidas del total (≠ MXN/USD)
}

/**
 * Total balance across active accounts for a user, converting USD → MXN.
 *
 * Performs ONE exchange-rate fetch (cached 1h in `exchange-rate.ts`),
 * so callers can use this without worrying about N+1 rate lookups.
 */
export async function calculateTotalBalance(userId: string): Promise<AccountBalanceBreakdown> {
  const accounts = await prisma.financialAccount.findMany({
    where: {
      userId,
      isActive: true,
    },
    select: {
      balance: true,
      currency: true,
    },
  })

  return summarizeBalances(accounts)
}

/**
 * Pure aggregator that turns raw {balance, currency} rows into the breakdown
 * shape. Exposed so other helpers (cashflow, safe-to-spend) can reuse the
 * same conversion logic without duplicating the rate fetch.
 */
export async function summarizeBalances(
  rows: { balance: number; currency: string }[],
): Promise<AccountBalanceBreakdown> {
  const rate = await getUSDtoMXNRate()

  let totalMXN = 0
  let totalUSD = 0
  const unknownSet = new Set<string>()

  for (const row of rows) {
    const cur = (row.currency || "MXN").toUpperCase()
    if (cur === "MXN") totalMXN += row.balance
    else if (cur === "USD") totalUSD += row.balance
    else unknownSet.add(cur)
  }

  const totalUSDConverted = totalUSD * rate
  const total = totalMXN + totalUSDConverted

  return {
    total: Math.round(total * 100) / 100,
    totalMXN: Math.round(totalMXN * 100) / 100,
    totalUSD: Math.round(totalUSD * 100) / 100,
    totalUSDConverted: Math.round(totalUSDConverted * 100) / 100,
    exchangeRate: rate,
    accountCount: rows.length,
    currency: "MXN",
    unknownCurrencies: Array.from(unknownSet),
  }
}
