import { prisma } from "@/lib/db/prisma"
import { syncAllActiveWallets } from "./sync"
import { processBatchFiscalEvents } from "./fiscal-engine"

const SYNC_INTERVAL_MS = 60 * 60 * 1000 // 1 hour
const INITIAL_DELAY_MS = 30 * 1000 // 30 seconds

/**
 * Run onchain sync for all users with active blockchain API credentials.
 * Same logic as POST /api/cron/onchain but without HTTP layer.
 */
async function runOnchainSync() {
  console.log("[Cron] Starting onchain auto-sync...")

  const credentials = await prisma.aICredential.findMany({
    where: {
      provider: { in: ["ARBISCAN", "COVALENT"] },
      isActive: true,
    },
    select: { userId: true },
    distinct: ["userId"],
  })

  for (const { userId } of credentials) {
    try {
      const syncResults = await syncAllActiveWallets(userId)
      const totalNew = syncResults.reduce((s, r) => s + r.newTransactions, 0)

      // Process fiscal events for each wallet
      const wallets = await prisma.onchainWallet.findMany({
        where: { userId, isActive: true },
        select: { id: true },
      })

      let totalFiscal = 0
      for (const wallet of wallets) {
        const fiscal = await processBatchFiscalEvents(wallet.id)
        totalFiscal += fiscal.processed
      }

      if (totalNew > 0 || totalFiscal > 0) {
        console.log(
          `[Cron] User ${userId.substring(0, 8)}... — ${syncResults.length} wallets, ${totalNew} new tx, ${totalFiscal} fiscal events`
        )
      }
    } catch (error) {
      console.error(`[Cron] Error syncing user ${userId.substring(0, 8)}...:`, error)
    }
  }

  console.log("[Cron] Onchain auto-sync completed")
}

/**
 * Start the onchain cron job with an initial delay and recurring interval.
 */
export function startOnchainCronJob() {
  console.log("[Cron] Onchain auto-sync scheduled (every 1 hour)")

  setTimeout(() => {
    runOnchainSync().catch((err) =>
      console.error("[Cron] Initial sync error:", err)
    )

    setInterval(() => {
      runOnchainSync().catch((err) =>
        console.error("[Cron] Sync interval error:", err)
      )
    }, SYNC_INTERVAL_MS)
  }, INITIAL_DELAY_MS)
}
