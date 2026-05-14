import type { AccountBalanceBreakdown } from "@/lib/finance/account-utils"

interface Props {
  balance: AccountBalanceBreakdown
  variant?: "compact" | "hero"
}

function formatMXN(value: number) {
  return value.toLocaleString("es-MX", { minimumFractionDigits: 2 })
}

function formatRate(rate: number) {
  return rate.toFixed(2)
}

export default function AccountBalanceSummary({ balance, variant = "compact" }: Props) {
  const hasUSD = balance.totalUSD > 0
  const hasUnknown = balance.unknownCurrencies.length > 0
  const isHero = variant === "hero"

  const titleSize = isHero ? "text-2xl sm:text-3xl" : "text-2xl"
  const padding = isHero ? "p-6" : "p-4"

  return (
    <div className={`bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg shadow-lg ${padding} text-white`}>
      <p className="text-blue-100 text-sm font-medium">Balance Total</p>
      <p className={`${titleSize} font-bold mt-1 truncate`}>
        ${formatMXN(balance.total)}
        <span className="text-sm font-normal ml-1">MXN</span>
      </p>

      {/* Desglose por divisa: solo si hay cuentas en USD */}
      {hasUSD && (
        <p className="text-blue-100 text-xs mt-2">
          MXN ${formatMXN(balance.totalMXN)} · USD ${formatMXN(balance.totalUSD)}
          {" "}<span className="text-blue-200">(≈ ${formatMXN(balance.totalUSDConverted)} @ {formatRate(balance.exchangeRate)})</span>
        </p>
      )}

      <p className="text-blue-200 text-xs mt-1">
        {balance.accountCount} cuenta{balance.accountCount !== 1 ? "s" : ""}
        {hasUSD ? " · multi-divisa" : ""}
      </p>

      {hasUnknown && (
        <p className="text-yellow-200 text-xs mt-2">
          ⚠ Divisa{balance.unknownCurrencies.length !== 1 ? "s" : ""} no soportada{balance.unknownCurrencies.length !== 1 ? "s" : ""} excluida{balance.unknownCurrencies.length !== 1 ? "s" : ""} del total: {balance.unknownCurrencies.join(", ")}
        </p>
      )}
    </div>
  )
}
