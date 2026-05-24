export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { startOnchainCronJob } =
        await import("@/lib/finance/onchain/cron-scheduler");
      startOnchainCronJob();
    } catch (error) {
      // Log but don't block app startup
      console.error(
        "[Instrumentation] Failed to start onchain cron job:",
        error instanceof Error ? error.message : error,
      );
      console.warn(
        "[Instrumentation] App will continue without onchain auto-sync",
      );
    }
  }
}
