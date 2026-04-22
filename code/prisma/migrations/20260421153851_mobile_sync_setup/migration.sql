-- AlterTable
ALTER TABLE "budgets" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "cardio_sessions" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "credit_cards" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "exercise_sets" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "exercises" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "family_members" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "financial_accounts" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "food_items" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "meals" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "nutrition_goals" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "reminders" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "time_logs" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "workout_progress" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "workouts" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "sync_devices" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "deviceName" TEXT,
    "appVersion" TEXT,
    "userAgent" TEXT,
    "currentTokenFamily" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "lastPushedAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sync_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_operation_log" (
    "opId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "serverId" TEXT,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_operation_log_pkey" PRIMARY KEY ("opId")
);

-- CreateIndex
CREATE INDEX "sync_devices_userId_idx" ON "sync_devices"("userId");

-- CreateIndex
CREATE INDEX "sync_devices_userId_revokedAt_idx" ON "sync_devices"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "sync_operation_log_deviceId_appliedAt_idx" ON "sync_operation_log"("deviceId", "appliedAt");

-- CreateIndex
CREATE INDEX "budgets_userId_updatedAt_idx" ON "budgets"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "budgets_userId_deletedAt_idx" ON "budgets"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "cardio_sessions_workoutId_updatedAt_idx" ON "cardio_sessions"("workoutId", "updatedAt");

-- CreateIndex
CREATE INDEX "cardio_sessions_workoutId_deletedAt_idx" ON "cardio_sessions"("workoutId", "deletedAt");

-- CreateIndex
CREATE INDEX "credit_cards_userId_updatedAt_idx" ON "credit_cards"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "credit_cards_userId_deletedAt_idx" ON "credit_cards"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "events_userId_updatedAt_idx" ON "events"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "events_userId_deletedAt_idx" ON "events"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "exercise_sets_exerciseId_updatedAt_idx" ON "exercise_sets"("exerciseId", "updatedAt");

-- CreateIndex
CREATE INDEX "exercise_sets_exerciseId_deletedAt_idx" ON "exercise_sets"("exerciseId", "deletedAt");

-- CreateIndex
CREATE INDEX "exercises_workoutId_updatedAt_idx" ON "exercises"("workoutId", "updatedAt");

-- CreateIndex
CREATE INDEX "exercises_workoutId_deletedAt_idx" ON "exercises"("workoutId", "deletedAt");

-- CreateIndex
CREATE INDEX "family_members_userId_updatedAt_idx" ON "family_members"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "family_members_userId_deletedAt_idx" ON "family_members"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "financial_accounts_userId_updatedAt_idx" ON "financial_accounts"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "financial_accounts_userId_deletedAt_idx" ON "financial_accounts"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "food_items_mealId_updatedAt_idx" ON "food_items"("mealId", "updatedAt");

-- CreateIndex
CREATE INDEX "food_items_mealId_deletedAt_idx" ON "food_items"("mealId", "deletedAt");

-- CreateIndex
CREATE INDEX "meals_userId_updatedAt_idx" ON "meals"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "meals_userId_deletedAt_idx" ON "meals"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "nutrition_goals_userId_updatedAt_idx" ON "nutrition_goals"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "nutrition_goals_userId_deletedAt_idx" ON "nutrition_goals"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "reminders_userId_updatedAt_idx" ON "reminders"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "reminders_userId_deletedAt_idx" ON "reminders"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "time_logs_userId_updatedAt_idx" ON "time_logs"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "time_logs_userId_deletedAt_idx" ON "time_logs"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "transactions_userId_updatedAt_idx" ON "transactions"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "transactions_userId_deletedAt_idx" ON "transactions"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "workout_progress_exerciseId_updatedAt_idx" ON "workout_progress"("exerciseId", "updatedAt");

-- CreateIndex
CREATE INDEX "workout_progress_exerciseId_deletedAt_idx" ON "workout_progress"("exerciseId", "deletedAt");

-- CreateIndex
CREATE INDEX "workouts_userId_updatedAt_idx" ON "workouts"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "workouts_userId_deletedAt_idx" ON "workouts"("userId", "deletedAt");

-- AddForeignKey
ALTER TABLE "sync_devices" ADD CONSTRAINT "sync_devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
