-- CreateEnum
CREATE TYPE "TaxRegime" AS ENUM ('R605_SUELDOS', 'R612_EMPRESARIAL', 'R607_ENAJENACION', 'R606_ARRENDAMIENTO', 'R614_INTERESES', 'R611_DIVIDENDOS');

-- CreateEnum
CREATE TYPE "FiscalIncomeSource" AS ENUM ('TRANSACTION', 'MANUAL', 'ONCHAIN');

-- CreateEnum
CREATE TYPE "ArrendamientoDeductionMode" AS ENUM ('BLIND_35', 'REAL_EXPENSES');

-- CreateTable
CREATE TABLE "fiscal_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "regimes" "TaxRegime"[],
    "rfc" TEXT,
    "fiscalYear" INTEGER NOT NULL DEFAULT 2026,
    "arrendamientoMode" "ArrendamientoDeductionMode",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_incomes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "regime" "TaxRegime" NOT NULL,
    "source" "FiscalIncomeSource" NOT NULL DEFAULT 'MANUAL',
    "transactionId" TEXT,
    "description" TEXT NOT NULL,
    "grossAmount" DOUBLE PRECISION NOT NULL,
    "isrWithheld" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netAmount" DOUBLE PRECISION NOT NULL,
    "payerName" TEXT,
    "payerRfc" TEXT,
    "period" TIMESTAMP(3) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_incomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_deductions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "regime" "TaxRegime",
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "receiptNumber" TEXT,
    "payeeName" TEXT,
    "payeeRfc" TEXT,
    "period" TIMESTAMP(3) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_deductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_isr_calculations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "period" TIMESTAMP(3) NOT NULL,
    "isAnnual" BOOLEAN NOT NULL DEFAULT false,
    "totalIncome" DOUBLE PRECISION NOT NULL,
    "totalDeductions" DOUBLE PRECISION NOT NULL,
    "taxableBase" DOUBLE PRECISION NOT NULL,
    "lowerLimit" DOUBLE PRECISION NOT NULL,
    "surplus" DOUBLE PRECISION NOT NULL,
    "surplusRate" DOUBLE PRECISION NOT NULL,
    "surplusTax" DOUBLE PRECISION NOT NULL,
    "fixedFee" DOUBLE PRECISION NOT NULL,
    "grossIsr" DOUBLE PRECISION NOT NULL,
    "totalWithheld" DOUBLE PRECISION NOT NULL,
    "previousPayments" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isrPayable" DOUBLE PRECISION NOT NULL,
    "isrInFavor" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_isr_calculations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_profiles_userId_key" ON "fiscal_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_incomes_transactionId_key" ON "fiscal_incomes"("transactionId");

-- CreateIndex
CREATE INDEX "fiscal_incomes_userId_regime_period_idx" ON "fiscal_incomes"("userId", "regime", "period");

-- CreateIndex
CREATE INDEX "fiscal_incomes_userId_period_idx" ON "fiscal_incomes"("userId", "period");

-- CreateIndex
CREATE INDEX "fiscal_deductions_userId_period_idx" ON "fiscal_deductions"("userId", "period");

-- CreateIndex
CREATE INDEX "fiscal_deductions_userId_categoryId_idx" ON "fiscal_deductions"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "fiscal_deductions_categoryId_idx" ON "fiscal_deductions"("categoryId");

-- CreateIndex
CREATE INDEX "fiscal_isr_calculations_userId_period_idx" ON "fiscal_isr_calculations"("userId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_isr_calculations_userId_period_isAnnual_key" ON "fiscal_isr_calculations"("userId", "period", "isAnnual");

-- AddForeignKey
ALTER TABLE "fiscal_profiles" ADD CONSTRAINT "fiscal_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_incomes" ADD CONSTRAINT "fiscal_incomes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_incomes" ADD CONSTRAINT "fiscal_incomes_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_deductions" ADD CONSTRAINT "fiscal_deductions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_deductions" ADD CONSTRAINT "fiscal_deductions_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiscal_isr_calculations" ADD CONSTRAINT "fiscal_isr_calculations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
