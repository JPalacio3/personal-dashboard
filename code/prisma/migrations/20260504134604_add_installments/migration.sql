-- CreateEnum
CREATE TYPE "InstallmentKind" AS ENUM ('CC_MSI', 'PERSONAL_LOAN', 'BNPL');

-- CreateTable
CREATE TABLE "installment_debts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "InstallmentKind" NOT NULL,
    "principal" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MXN',
    "installmentAmount" DOUBLE PRECISION NOT NULL,
    "totalInstallments" INTEGER NOT NULL,
    "paidInstallments" INTEGER NOT NULL DEFAULT 0,
    "startDate" TIMESTAMP(3) NOT NULL,
    "paymentDay" INTEGER NOT NULL,
    "creditCardId" TEXT,
    "fromAccountId" TEXT,
    "interestRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "installment_debts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "installment_debts_userId_isActive_idx" ON "installment_debts"("userId", "isActive");

-- CreateIndex
CREATE INDEX "installment_debts_userId_paymentDay_idx" ON "installment_debts"("userId", "paymentDay");

-- CreateIndex
CREATE INDEX "installment_debts_creditCardId_idx" ON "installment_debts"("creditCardId");

-- CreateIndex
CREATE INDEX "installment_debts_fromAccountId_idx" ON "installment_debts"("fromAccountId");

-- AddForeignKey
ALTER TABLE "installment_debts" ADD CONSTRAINT "installment_debts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installment_debts" ADD CONSTRAINT "installment_debts_creditCardId_fkey" FOREIGN KEY ("creditCardId") REFERENCES "credit_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installment_debts" ADD CONSTRAINT "installment_debts_fromAccountId_fkey" FOREIGN KEY ("fromAccountId") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
