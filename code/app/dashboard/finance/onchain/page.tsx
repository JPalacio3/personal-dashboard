import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import FinanceModeTabs from "@/components/finance/FinanceModeTabs"
import CovalentKeyForm from "@/components/finance/onchain/CovalentKeyForm"
import ArbiscanKeyForm from "@/components/finance/onchain/ArbiscanKeyForm"
import WalletForm from "@/components/finance/onchain/WalletForm"
import WalletList from "@/components/finance/onchain/WalletList"
import OnchainTransactionTable from "@/components/finance/onchain/OnchainTransactionTable"
import FiscalSummaryCard from "@/components/finance/onchain/FiscalSummaryCard"
import WalletBalanceCards from "@/components/finance/onchain/WalletBalanceCards"
import Link from "next/link"

export default async function OnchainPage() {
  const user = await requireAuth()

  const [
    accountCount,
    cardCount,
    walletCount,
    hasCovalentKey,
    hasArbiscanKey,
    wallets,
    transactions,
    fiscalEvents,
  ] = await Promise.all([
    prisma.financialAccount.count({
      where: { userId: user.id, isActive: true },
    }),
    prisma.creditCard.count({
      where: { userId: user.id, isActive: true },
    }),
    prisma.onchainWallet.count({
      where: { userId: user.id },
    }),
    prisma.aICredential
      .findFirst({
        where: { userId: user.id, provider: "COVALENT", isActive: true },
        select: { id: true },
      })
      .then((c) => !!c),
    prisma.aICredential
      .findFirst({
        where: { userId: user.id, provider: "ARBISCAN", isActive: true },
        select: { id: true },
      })
      .then((c) => !!c),
    prisma.onchainWallet.findMany({
      where: { userId: user.id },
      include: {
        _count: { select: { transactions: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.onchainTransaction.findMany({
      where: { wallet: { userId: user.id } },
      include: {
        wallet: {
          select: { id: true, label: true },
        },
        fiscalEvent: {
          select: { gainLossUSD: true, gainLossMXN: true, costBasisUSD: true, proceedsUSD: true },
        },
      },
      orderBy: { timestamp: "desc" },
      take: 1000,
    }),
    prisma.onchainFiscalEvent.findMany({
      where: { transaction: { wallet: { userId: user.id } } },
      select: {
        gainLossUSD: true,
        gainLossMXN: true,
        costBasisUSD: true,
        proceedsUSD: true,
        gasFeeDeduction: true,
      },
    }),
  ])

  // Calculate totalClosedPnlUSD from HL transactions without fiscal events
  const totalClosedPnlUSD = transactions
    .filter((tx) => tx.closedPnl != null && !tx.fiscalEvent)
    .reduce((sum, tx) => sum + (tx.closedPnl ?? 0), 0)

  const fiscalSummary = {
    totalEvents: fiscalEvents.length,
    totalGainLossUSD: fiscalEvents.reduce((s, e) => s + e.gainLossUSD, 0),
    totalGainLossMXN: fiscalEvents.reduce((s, e) => s + e.gainLossMXN, 0),
    totalCostBasisUSD: fiscalEvents.reduce((s, e) => s + e.costBasisUSD, 0),
    totalProceedsUSD: fiscalEvents.reduce((s, e) => s + e.proceedsUSD, 0),
    totalGasFees: fiscalEvents.reduce((s, e) => s + e.gasFeeDeduction, 0),
    totalClosedPnlUSD: totalClosedPnlUSD !== 0 ? totalClosedPnlUSD : undefined,
  }

  // Calculate wallet balances + reinvestment metrics grouped by source
  const walletMetricsMap = new Map<string, {
    walletLabel: string
    sources: Map<string, {
      totalGainLossUSD: number; totalGasUSD: number; txCount: number
      totalCostBasisUSD: number; totalProceedsUSD: number
      wins: number; losses: number
      sumWins: number; sumLosses: number
      bestTradeUSD: number; worstTradeUSD: number
    }>
  }>()

  for (const tx of transactions) {
    if (!walletMetricsMap.has(tx.wallet.id)) {
      walletMetricsMap.set(tx.wallet.id, {
        walletLabel: tx.wallet.label,
        sources: new Map(),
      })
    }
    const wb = walletMetricsMap.get(tx.wallet.id)!
    if (!wb.sources.has(tx.dataSource)) {
      wb.sources.set(tx.dataSource, {
        totalGainLossUSD: 0, totalGasUSD: 0, txCount: 0,
        totalCostBasisUSD: 0, totalProceedsUSD: 0,
        wins: 0, losses: 0, sumWins: 0, sumLosses: 0,
        bestTradeUSD: -Infinity, worstTradeUSD: Infinity,
      })
    }
    const src = wb.sources.get(tx.dataSource)!
    const gl = tx.fiscalEvent?.gainLossUSD ?? tx.closedPnl ?? 0
    src.totalGainLossUSD += gl
    src.totalGasUSD += tx.gasFeeUSD ?? 0
    src.txCount++
    src.totalCostBasisUSD += tx.fiscalEvent?.costBasisUSD ?? 0
    src.totalProceedsUSD += tx.fiscalEvent?.proceedsUSD ?? 0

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

  const walletBalances = Array.from(walletMetricsMap.entries()).map(([walletId, wb]) => {
    const sources = Array.from(wb.sources.entries()).map(([dataSource, raw]) => {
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

    // Aggregate wallet-level metrics from raw source data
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

    const allBest = rawSources.filter(r => r.bestTradeUSD !== -Infinity).map(r => r.bestTradeUSD)
    const allWorst = rawSources.filter(r => r.worstTradeUSD !== Infinity).map(r => r.worstTradeUSD)

    return {
      walletId,
      walletLabel: wb.walletLabel,
      sources,
      totalGainLossUSD: totalGainLoss,
      totalGasUSD: totalGas,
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

  return (
    <div className="p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              Finanzas
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-2">
              Tracker fiscal on-chain — Arbitrum / Hyperliquid
            </p>
          </div>
          {fiscalEvents.length > 0 && (
            <Link
              href="/dashboard/finance/onchain/reports"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors"
            >
              Ver Reporte Fiscal
            </Link>
          )}
        </div>

        <FinanceModeTabs
          accountCount={accountCount}
          cardCount={cardCount}
          walletCount={walletCount}
        />

        {/* API Key Configuration */}
        <div className="mb-6 space-y-3">
          <ArbiscanKeyForm hasKey={hasArbiscanKey} />
          <CovalentKeyForm hasKey={hasCovalentKey} />
        </div>

        {/* Fiscal Summary */}
        {fiscalEvents.length > 0 && (
          <div className="mb-6">
            <FiscalSummaryCard summary={fiscalSummary} />
          </div>
        )}

        {/* Wallet Balances */}
        {walletBalances.length > 0 && walletBalances.some((wb) => wb.totalGainLossUSD !== 0 || wb.totalGasUSD !== 0) && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Balance por Wallet
            </h2>
            <WalletBalanceCards balances={walletBalances} />
          </div>
        )}

        {/* Wallets Section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Wallets
            </h2>
            <WalletForm />
          </div>
          <WalletList wallets={wallets} />
        </div>

        {/* Transactions Table */}
        {transactions.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Transacciones On-Chain
            </h2>
            <OnchainTransactionTable
              transactions={transactions}
              wallets={wallets.map((w) => ({ id: w.id, label: w.label }))}
            />
          </div>
        )}
      </div>
    </div>
  )
}
