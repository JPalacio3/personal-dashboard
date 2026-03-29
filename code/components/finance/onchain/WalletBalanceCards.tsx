"use client"

import { useState, useMemo } from "react"

// --- Types ---

interface TransactionData {
  walletId: string
  walletLabel: string
  dataSource: string
  timestamp: string
  type: string
  fiscalEvent: { gainLossUSD: number; costBasisUSD: number; proceedsUSD: number } | null
  closedPnl: number | null
  gasFeeUSD: number | null
  tokenSoldAmount: number | null
  tokenSoldPriceUSD: number | null
  tokenBoughtAmount: number | null
  tokenBoughtPriceUSD: number | null
}

interface InventoryItem {
  walletId: string
  tokenSymbol: string
  totalAmount: number
  avgCostBasisUSD: number
}

interface WalletBalanceCardsProps {
  transactions: TransactionData[]
  inventory: InventoryItem[]
  latestPrices: Record<string, number>
}

interface SourceMetrics {
  dataSource: string
  totalGainLossUSD: number
  totalGasUSD: number
  txCount: number
  totalCostBasisUSD: number
  totalProceedsUSD: number
  roiPercent: number | null
  winRate: number | null
  profitFactor: number | null
  avgTradeUSD: number | null
  bestTradeUSD: number | null
  worstTradeUSD: number | null
  gasCostRatio: number | null
  totalTrades: number
}

interface WalletMetrics {
  walletId: string
  walletLabel: string
  sources: SourceMetrics[]
  totalGainLossUSD: number
  totalGasUSD: number
  totalInvestedUSD: number
  currentValueUSD: number | null
  roiPercent: number | null
  winRate: number | null
  profitFactor: number | null
  avgTradeUSD: number | null
  bestTradeUSD: number | null
  worstTradeUSD: number | null
  gasCostRatio: number | null
  totalTrades: number
}

// --- Time Filter ---

type TimeFilter = "ALL" | "1W" | "1M" | "3M" | "6M" | "1Y"

const TIME_OPTIONS: { key: TimeFilter; label: string }[] = [
  { key: "ALL", label: "Todo" },
  { key: "1W", label: "1 Sem" },
  { key: "1M", label: "1 Mes" },
  { key: "3M", label: "3 Meses" },
  { key: "6M", label: "6 Meses" },
  { key: "1Y", label: "1 Año" },
]

function getTimeFilterCutoff(filter: TimeFilter): Date | null {
  if (filter === "ALL") return null
  const now = new Date()
  switch (filter) {
    case "1W":
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)
    case "1M":
      return new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
    case "3M":
      return new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
    case "6M":
      return new Date(now.getFullYear(), now.getMonth() - 6, now.getDate())
    case "1Y":
      return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())
    default:
      return null
  }
}

// --- Helpers ---

function sourceLabel(ds: string): string {
  switch (ds) {
    case "HYPERLIQUID": return "Hyperliquid (Perps)"
    case "ARBISCAN": return "Arbitrum On-Chain"
    case "COVALENT": return "Arbitrum On-Chain"
    default: return ds
  }
}

function sourceTag(ds: string): string {
  switch (ds) {
    case "HYPERLIQUID": return "HL"
    case "ARBISCAN": return "L2"
    case "COVALENT": return "L2"
    default: return ds
  }
}

function formatUSD(value: number): string {
  return `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

function formatPercent(value: number | null): string {
  if (value == null) return "-"
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`
}

function formatProfitFactor(value: number | null): string {
  if (value == null) return "-"
  if (value === Infinity) return "∞"
  return value.toFixed(2)
}

function glColor(value: number): string {
  return value >= 0
    ? "text-green-600 dark:text-green-400"
    : "text-red-600 dark:text-red-400"
}

// --- Metric with Tooltip ---

function Metric({
  label,
  value,
  tooltip,
  color,
}: {
  label: string
  value: string
  tooltip: string
  color?: string
}) {
  return (
    <div className="relative group/metric flex flex-col">
      <span className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight flex items-center gap-0.5">
        {label}
        <span className="inline-flex items-center justify-center w-3 h-3 rounded-full text-[8px] text-gray-400 dark:text-gray-500 border border-gray-300 dark:border-gray-600 cursor-help shrink-0">
          ?
        </span>
      </span>
      <span className={`text-xs font-semibold leading-tight ${color ?? "text-gray-900 dark:text-white"}`}>
        {value}
      </span>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/metric:block bg-gray-900 dark:bg-gray-700 text-white text-[10px] px-2 py-1 rounded shadow-lg whitespace-nowrap z-20 pointer-events-none">
        {tooltip}
      </div>
    </div>
  )
}

// --- Metrics Calculation ---

interface RawSourceAccum {
  totalGainLossUSD: number
  totalGasUSD: number
  txCount: number
  totalCostBasisUSD: number
  totalProceedsUSD: number
  wins: number
  losses: number
  sumWins: number
  sumLosses: number
  bestTradeUSD: number
  worstTradeUSD: number
}

function calculateWalletMetrics(
  transactions: TransactionData[],
  inventory: InventoryItem[],
  latestPrices: Record<string, number>,
  timeFilter: TimeFilter
): WalletMetrics[] {
  const cutoff = getTimeFilterCutoff(timeFilter)

  const filtered = cutoff
    ? transactions.filter((tx) => new Date(tx.timestamp) >= cutoff)
    : transactions

  // Group by wallet → source
  const walletMap = new Map<
    string,
    { walletLabel: string; sources: Map<string, RawSourceAccum> }
  >()

  for (const tx of filtered) {
    if (!walletMap.has(tx.walletId)) {
      walletMap.set(tx.walletId, { walletLabel: tx.walletLabel, sources: new Map() })
    }
    const wb = walletMap.get(tx.walletId)!
    if (!wb.sources.has(tx.dataSource)) {
      wb.sources.set(tx.dataSource, {
        totalGainLossUSD: 0, totalGasUSD: 0, txCount: 0,
        totalCostBasisUSD: 0, totalProceedsUSD: 0,
        wins: 0, losses: 0, sumWins: 0, sumLosses: 0,
        bestTradeUSD: -Infinity, worstTradeUSD: Infinity,
      })
    }
    const src = wb.sources.get(tx.dataSource)!

    // Estimate costBasis and proceeds from token data when no fiscal event
    const costBasis = tx.fiscalEvent?.costBasisUSD
      ?? (tx.tokenSoldAmount && tx.tokenSoldPriceUSD
        ? tx.tokenSoldAmount * tx.tokenSoldPriceUSD : 0)
    const proceeds = tx.fiscalEvent?.proceedsUSD
      ?? (tx.tokenBoughtAmount && tx.tokenBoughtPriceUSD
        ? tx.tokenBoughtAmount * tx.tokenBoughtPriceUSD : 0)

    // LP_ADD: counts as investment only, not a trade with G/P
    if (tx.type === "LP_ADD") {
      src.totalCostBasisUSD += costBasis
      src.totalGasUSD += tx.gasFeeUSD ?? 0
      src.txCount++
      continue
    }

    // LP_REMOVE: counts as proceeds (tokens received back)
    if (tx.type === "LP_REMOVE" && !tx.fiscalEvent && tx.closedPnl == null) {
      src.totalProceedsUSD += proceeds
      src.totalGasUSD += tx.gasFeeUSD ?? 0
      src.txCount++
      continue
    }

    // Hyperliquid perpetual trades: track G/P but NOT costBasis
    // (HL recycles the same capital across many trades, accumulating
    //  costBasis would inflate "Invertido" to total traded volume)
    if (tx.dataSource === "HYPERLIQUID") {
      const gl = tx.fiscalEvent?.gainLossUSD ?? tx.closedPnl ?? 0
      src.totalGainLossUSD += gl
      src.totalGasUSD += tx.gasFeeUSD ?? 0
      src.txCount++
      if (tx.fiscalEvent || tx.closedPnl != null) {
        if (gl >= 0) { src.wins++; src.sumWins += gl }
        else { src.losses++; src.sumLosses += Math.abs(gl) }
        if (gl > src.bestTradeUSD) src.bestTradeUSD = gl
        if (gl < src.worstTradeUSD) src.worstTradeUSD = gl
      }
      continue
    }

    // Normal flow: on-chain SWAPs
    const gl = tx.fiscalEvent?.gainLossUSD ?? tx.closedPnl ?? 0
    src.totalGainLossUSD += gl
    src.totalCostBasisUSD += costBasis
    src.totalProceedsUSD += proceeds
    src.totalGasUSD += tx.gasFeeUSD ?? 0
    src.txCount++

    // Only count win/loss for trades with actual G/P data
    if (tx.fiscalEvent || tx.closedPnl != null) {
      if (gl >= 0) {
        src.wins++
        src.sumWins += gl
      } else {
        src.losses++
        src.sumLosses += Math.abs(gl)
      }
      if (gl > src.bestTradeUSD) src.bestTradeUSD = gl
      if (gl < src.worstTradeUSD) src.worstTradeUSD = gl
    }
  }

  // Build inventory lookup per wallet
  const inventoryByWallet = new Map<string, InventoryItem[]>()
  for (const item of inventory) {
    if (!inventoryByWallet.has(item.walletId)) {
      inventoryByWallet.set(item.walletId, [])
    }
    inventoryByWallet.get(item.walletId)!.push(item)
  }

  return Array.from(walletMap.entries()).map(([walletId, wb]) => {
    const sources: SourceMetrics[] = Array.from(wb.sources.entries()).map(([dataSource, raw]) => {
      const totalTrades = raw.wins + raw.losses
      return {
        dataSource,
        totalGainLossUSD: raw.totalGainLossUSD,
        totalGasUSD: raw.totalGasUSD,
        txCount: raw.txCount,
        totalCostBasisUSD: raw.totalCostBasisUSD,
        totalProceedsUSD: raw.totalProceedsUSD,
        roiPercent: raw.totalCostBasisUSD > 0 ? (raw.totalGainLossUSD / raw.totalCostBasisUSD) * 100 : null,
        winRate: totalTrades > 0 ? (raw.wins / totalTrades) * 100 : null,
        profitFactor: raw.sumLosses > 0 ? raw.sumWins / raw.sumLosses : raw.sumWins > 0 ? Infinity : null,
        avgTradeUSD: totalTrades > 0 ? raw.totalGainLossUSD / totalTrades : null,
        bestTradeUSD: raw.bestTradeUSD !== -Infinity ? raw.bestTradeUSD : null,
        worstTradeUSD: raw.worstTradeUSD !== Infinity ? raw.worstTradeUSD : null,
        gasCostRatio: raw.totalProceedsUSD > 0 ? (raw.totalGasUSD / raw.totalProceedsUSD) * 100 : null,
        totalTrades,
      }
    })

    // Aggregate wallet-level metrics
    const rawSources = Array.from(wb.sources.values())
    const totalCostBasis = rawSources.reduce((s, r) => s + r.totalCostBasisUSD, 0)
    const totalGainLoss = rawSources.reduce((s, r) => s + r.totalGainLossUSD, 0)
    const totalGas = rawSources.reduce((s, r) => s + r.totalGasUSD, 0)
    const totalProceeds = rawSources.reduce((s, r) => s + r.totalProceedsUSD, 0)
    const totalWins = rawSources.reduce((s, r) => s + r.wins, 0)
    const totalLosses = rawSources.reduce((s, r) => s + r.losses, 0)
    const totalTrades = totalWins + totalLosses
    const sumWinsAll = rawSources.reduce((s, r) => s + r.sumWins, 0)
    const sumLossesAll = rawSources.reduce((s, r) => s + r.sumLosses, 0)

    const allBest = rawSources.filter((r) => r.bestTradeUSD !== -Infinity).map((r) => r.bestTradeUSD)
    const allWorst = rawSources.filter((r) => r.worstTradeUSD !== Infinity).map((r) => r.worstTradeUSD)

    // Inventory-based values for this wallet
    const walletInventory = inventoryByWallet.get(walletId) ?? []
    let currentValueUSD: number | null = null
    let inventoryInvestedUSD = 0
    if (walletInventory.length > 0) {
      let currentTotal = 0
      let hasPrice = false
      for (const item of walletInventory) {
        if (item.totalAmount > 0) {
          // Invested = avgCostBasis * totalAmount (what was paid for current holdings)
          inventoryInvestedUSD += item.avgCostBasisUSD * item.totalAmount
          // Current value from live prices
          const price = latestPrices[item.tokenSymbol]
          if (price != null) {
            currentTotal += item.totalAmount * price
            hasPrice = true
          }
        }
      }
      currentValueUSD = hasPrice ? currentTotal : null
    }

    // For HL wallets, calculate net deposited capital from COVALENT transfers
    const hasHLSource = wb.sources.has("HYPERLIQUID")
    let hlDepositedCapital = 0
    if (hasHLSource) {
      for (const tx of filtered) {
        if (tx.walletId !== walletId || tx.dataSource !== "COVALENT") continue
        if (tx.type === "TRANSFER_IN") {
          hlDepositedCapital += (tx.tokenBoughtAmount ?? 0) * (tx.tokenBoughtPriceUSD ?? 0)
        } else if (tx.type === "TRANSFER_OUT") {
          hlDepositedCapital -= (tx.tokenSoldAmount ?? 0) * (tx.tokenSoldPriceUSD ?? 0)
        }
      }
    }

    // Determine totalInvestedUSD based on available data
    let totalInvestedUSD: number
    if (inventoryInvestedUSD > 0) {
      // Inventory-based: tokens in hand × avg cost basis
      totalInvestedUSD = inventoryInvestedUSD
    } else if (hasHLSource) {
      // HL wallets with no inventory: use net deposited capital
      totalInvestedUSD = Math.max(0, hlDepositedCapital)
    } else {
      totalInvestedUSD = totalCostBasis
    }

    return {
      walletId,
      walletLabel: wb.walletLabel,
      sources,
      totalGainLossUSD: totalGainLoss,
      totalGasUSD: totalGas,
      totalInvestedUSD,
      currentValueUSD,
      roiPercent: totalCostBasis > 0 ? (totalGainLoss / totalCostBasis) * 100 : null,
      winRate: totalTrades > 0 ? (totalWins / totalTrades) * 100 : null,
      profitFactor: sumLossesAll > 0 ? sumWinsAll / sumLossesAll : sumWinsAll > 0 ? Infinity : null,
      avgTradeUSD: totalTrades > 0 ? totalGainLoss / totalTrades : null,
      bestTradeUSD: allBest.length > 0 ? Math.max(...allBest) : null,
      worstTradeUSD: allWorst.length > 0 ? Math.min(...allWorst) : null,
      gasCostRatio: totalProceeds > 0 ? (totalGas / totalProceeds) * 100 : null,
      totalTrades,
    }
  })
}

// --- Component ---

function getTimeFilterLabel(filter: TimeFilter): string {
  const opt = TIME_OPTIONS.find((o) => o.key === filter)
  return opt?.label ?? "Todo"
}

export default function WalletBalanceCards({ transactions, inventory, latestPrices }: WalletBalanceCardsProps) {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("ALL")
  const [showTimeOptions, setShowTimeOptions] = useState(false)

  const walletBalances = useMemo(
    () => calculateWalletMetrics(transactions, inventory, latestPrices, timeFilter),
    [transactions, inventory, latestPrices, timeFilter]
  )

  // Show wallet if it has any transactions (even LP-only), not just G/P or gas
  const visibleBalances = walletBalances.filter(
    (wb) => wb.totalGainLossUSD !== 0 || wb.totalGasUSD !== 0 || wb.totalInvestedUSD !== 0 || wb.currentValueUSD != null || wb.sources.some((s) => s.txCount > 0)
  )

  if (visibleBalances.length === 0 && timeFilter === "ALL") return null

  return (
    <div className="space-y-4">
      {/* Time Filter — Toggle on mobile, pills on desktop */}
      <div className="relative">
        {/* Mobile: toggle button */}
        <button
          onClick={() => setShowTimeOptions(!showTimeOptions)}
          className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 transition-colors"
        >
          Periodo: {getTimeFilterLabel(timeFilter)}
          <svg className={`w-3.5 h-3.5 transition-transform ${showTimeOptions ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>
        {/* Mobile: dropdown */}
        {showTimeOptions && (
          <div className="sm:hidden absolute top-full left-0 mt-1 z-20 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-1.5 flex flex-wrap gap-1.5">
            {TIME_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                onClick={() => { setTimeFilter(opt.key); setShowTimeOptions(false) }}
                className={`px-3 py-1.5 text-xs font-medium rounded-full whitespace-nowrap transition-colors ${
                  timeFilter === opt.key
                    ? "bg-purple-600 text-white"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
        {/* Desktop: pills inline */}
        <div className="hidden sm:flex items-center gap-2">
          {TIME_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => setTimeFilter(opt.key)}
              className={`px-3 py-1 text-xs font-medium rounded-full whitespace-nowrap transition-colors ${
                timeFilter === opt.key
                  ? "bg-purple-600 text-white"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {visibleBalances.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Sin datos para el periodo seleccionado.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleBalances.map((wb) => {
            const isProfit = wb.totalGainLossUSD >= 0
            return (
              <div
                key={wb.walletId}
                className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4"
              >
                {/* Header: wallet name + total G/P */}
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                    {wb.walletLabel}
                  </h3>
                  <div className="relative group/gp">
                    <span className={`text-lg font-bold ${glColor(wb.totalGainLossUSD)}`}>
                      {isProfit ? "+" : ""}{formatUSD(wb.totalGainLossUSD)}
                    </span>
                    <div className="absolute bottom-full right-0 mb-1 hidden group-hover/gp:block bg-gray-900 dark:bg-gray-700 text-white text-[10px] px-2 py-1 rounded shadow-lg whitespace-nowrap z-20 pointer-events-none">
                      Ganancia/Perdida total realizada (USD)
                    </div>
                  </div>
                </div>

                {/* Invested + Current Value */}
                <div className="flex items-center gap-3 mb-3 text-xs text-gray-500 dark:text-gray-400">
                  {wb.totalInvestedUSD > 0 && (
                    <div className="relative group/inv">
                      <span>Invertido: {formatUSD(wb.totalInvestedUSD)}</span>
                      <div className="absolute bottom-full left-0 mb-1 hidden group-hover/inv:block bg-gray-900 dark:bg-gray-700 text-white text-[10px] px-2 py-1 rounded shadow-lg whitespace-nowrap z-20 pointer-events-none">
                        Capital total invertido (sum cost basis)
                      </div>
                    </div>
                  )}
                  {wb.currentValueUSD != null && (
                    <div className="relative group/val">
                      <span>Valor actual: ~{formatUSD(wb.currentValueUSD)}</span>
                      <div className="absolute bottom-full left-0 mb-1 hidden group-hover/val:block bg-gray-900 dark:bg-gray-700 text-white text-[10px] px-2 py-1 rounded shadow-lg whitespace-nowrap z-20 pointer-events-none">
                        Estimado con ultimo precio conocido por token
                      </div>
                    </div>
                  )}
                </div>

                {/* Wallet-level metrics grid */}
                {wb.totalTrades > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-3 py-2 px-3 rounded-md bg-gray-50 dark:bg-gray-900/40">
                    <Metric
                      label="ROI"
                      value={formatPercent(wb.roiPercent)}
                      tooltip="Retorno: (G/P / Invertido) x 100"
                      color={wb.roiPercent != null ? glColor(wb.roiPercent) : undefined}
                    />
                    <Metric
                      label="Win Rate"
                      value={formatPercent(wb.winRate)}
                      tooltip="% de trades con ganancia vs total"
                      color={wb.winRate != null ? (wb.winRate >= 50 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400") : undefined}
                    />
                    <Metric
                      label="Profit Factor"
                      value={formatProfitFactor(wb.profitFactor)}
                      tooltip="Ganancias / Perdidas. >1 = rentable"
                      color={wb.profitFactor != null ? (wb.profitFactor >= 1 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400") : undefined}
                    />
                    <Metric
                      label="Prom/Trade"
                      value={wb.avgTradeUSD != null ? `${wb.avgTradeUSD >= 0 ? "+" : ""}${formatUSD(wb.avgTradeUSD)}` : "-"}
                      tooltip="G/P promedio por operacion"
                      color={wb.avgTradeUSD != null ? glColor(wb.avgTradeUSD) : undefined}
                    />
                    <Metric
                      label="Mejor"
                      value={wb.bestTradeUSD != null ? `+${formatUSD(wb.bestTradeUSD)}` : "-"}
                      tooltip="Trade con mayor ganancia en USD"
                      color="text-green-600 dark:text-green-400"
                    />
                    <Metric
                      label="Peor"
                      value={wb.worstTradeUSD != null ? formatUSD(wb.worstTradeUSD) : "-"}
                      tooltip="Trade con mayor perdida en USD"
                      color="text-red-600 dark:text-red-400"
                    />
                  </div>
                )}

                {/* Source breakdown */}
                <div className="space-y-2">
                  {wb.sources.map((src) => {
                    const srcProfit = src.totalGainLossUSD >= 0
                    return (
                      <div
                        key={src.dataSource}
                        className={`rounded-md px-3 py-2 ${
                          srcProfit
                            ? "bg-green-50 dark:bg-green-900/20"
                            : "bg-red-50 dark:bg-red-900/20"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
                            {sourceLabel(src.dataSource)}
                          </span>
                          <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                            {sourceTag(src.dataSource)}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className={`text-sm font-semibold ${glColor(src.totalGainLossUSD)}`}>
                            {srcProfit ? "+" : ""}{formatUSD(src.totalGainLossUSD)}
                          </span>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {src.txCount} txs · Gas: {formatUSD(src.totalGasUSD)}
                          </span>
                        </div>
                        {/* Source-level mini metrics */}
                        {src.totalTrades > 0 && (
                          <div className="flex gap-3 mt-1.5 pt-1.5 border-t border-gray-200/50 dark:border-gray-600/30">
                            {src.roiPercent != null && (
                              <span className={`text-[10px] font-medium ${glColor(src.roiPercent)}`}>
                                ROI {formatPercent(src.roiPercent)}
                              </span>
                            )}
                            {src.winRate != null && (
                              <span className={`text-[10px] font-medium ${src.winRate >= 50 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                                WR {src.winRate.toFixed(0)}%
                              </span>
                            )}
                            {src.profitFactor != null && (
                              <span className={`text-[10px] font-medium ${src.profitFactor >= 1 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                                PF {formatProfitFactor(src.profitFactor)}
                              </span>
                            )}
                            {src.gasCostRatio != null && (
                              <span className="text-[10px] text-gray-500 dark:text-gray-400">
                                Gas {src.gasCostRatio.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Footer */}
                <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700 flex justify-between text-xs text-gray-500 dark:text-gray-400">
                  <span>{wb.totalTrades} trades con G/P</span>
                  <span>
                    Gas total: {formatUSD(wb.totalGasUSD)}
                    {wb.gasCostRatio != null ? ` (${wb.gasCostRatio.toFixed(1)}%)` : ""}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
