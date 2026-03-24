-- AlterTable
ALTER TABLE "onchain_fiscal_events" ADD COLUMN     "closedPnlUSD" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "onchain_transactions" ADD COLUMN     "closedPnl" DOUBLE PRECISION;
