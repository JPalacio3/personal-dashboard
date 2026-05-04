-- AlterTable
ALTER TABLE "credit_cards" ADD COLUMN     "lastStatementBalance" DOUBLE PRECISION,
ADD COLUMN     "lastStatementDate" TIMESTAMP(3),
ADD COLUMN     "minimumPaymentRate" DOUBLE PRECISION NOT NULL DEFAULT 0.05;
