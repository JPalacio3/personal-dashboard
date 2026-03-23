interface SourceBalance {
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

interface WalletBalance {
  walletId: string
  walletLabel: string
  sources: SourceBalance[]
  totalGainLossUSD: number
  totalGasUSD: number
  roiPercent: number | null
  winRate: number | null
  profitFactor: number | null
  avgTradeUSD: number | null
  bestTradeUSD: number | null
  worstTradeUSD: number | null
  gasCostRatio: number | null
  totalTrades: number
}

interface WalletBalanceCardsProps {
  balances: WalletBalance[]
}

function sourceLabel(ds: string): string {
  switch (ds) {
    case "HYPERLIQUID": return "Hyperliquid"
    case "ARBISCAN": return "Arbiscan"
    case "COVALENT": return "Covalent"
    default: return ds
  }
}

function sourceTag(ds: string): string {
  switch (ds) {
    case "HYPERLIQUID": return "HL"
    case "ARBISCAN": return "ARB"
    case "COVALENT": return "CVT"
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

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] text-gray-500 dark:text-gray-400 leading-tight">{label}</span>
      <span className={`text-xs font-semibold leading-tight ${color ?? "text-gray-900 dark:text-white"}`}>{value}</span>
    </div>
  )
}

export default function WalletBalanceCards({ balances }: WalletBalanceCardsProps) {
  if (balances.length === 0) return null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {balances.map((wb) => {
        const isProfit = wb.totalGainLossUSD >= 0
        return (
          <div
            key={wb.walletId}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4"
          >
            {/* Header: wallet name + total G/P */}
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                {wb.walletLabel}
              </h3>
              <span className={`text-lg font-bold ${glColor(wb.totalGainLossUSD)}`}>
                {isProfit ? "+" : ""}{formatUSD(wb.totalGainLossUSD)}
              </span>
            </div>

            {/* Wallet-level metrics grid */}
            {wb.totalTrades > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-3 py-2 px-3 rounded-md bg-gray-50 dark:bg-gray-900/40">
                <Metric
                  label="ROI"
                  value={formatPercent(wb.roiPercent)}
                  color={wb.roiPercent != null ? glColor(wb.roiPercent) : undefined}
                />
                <Metric
                  label="Win Rate"
                  value={formatPercent(wb.winRate)}
                  color={wb.winRate != null ? (wb.winRate >= 50 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400") : undefined}
                />
                <Metric
                  label="Profit Factor"
                  value={formatProfitFactor(wb.profitFactor)}
                  color={wb.profitFactor != null ? (wb.profitFactor >= 1 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400") : undefined}
                />
                <Metric
                  label="Prom/Trade"
                  value={wb.avgTradeUSD != null ? `${wb.avgTradeUSD >= 0 ? "+" : ""}${formatUSD(wb.avgTradeUSD)}` : "-"}
                  color={wb.avgTradeUSD != null ? glColor(wb.avgTradeUSD) : undefined}
                />
                <Metric
                  label="Mejor"
                  value={wb.bestTradeUSD != null ? `+${formatUSD(wb.bestTradeUSD)}` : "-"}
                  color="text-green-600 dark:text-green-400"
                />
                <Metric
                  label="Peor"
                  value={wb.worstTradeUSD != null ? formatUSD(wb.worstTradeUSD) : "-"}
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
              <span>Gas total: {formatUSD(wb.totalGasUSD)}{wb.gasCostRatio != null ? ` (${wb.gasCostRatio.toFixed(1)}%)` : ""}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
