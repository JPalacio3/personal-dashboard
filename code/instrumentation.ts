export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startOnchainCronJob } = await import(
      "@/lib/finance/onchain/cron-scheduler"
    )
    startOnchainCronJob()
  }
}
