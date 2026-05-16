-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('WORKOUT_REMINDER', 'WORKOUT_STREAK_RISK', 'ACHIEVEMENT_UNLOCKED', 'MEAL_REMINDER', 'WATER_REMINDER', 'BILL_DUE', 'INSTALLMENT_DUE', 'FAMILY_EVENT', 'FAMILY_REMINDER');

-- AlterTable
ALTER TABLE "sync_devices" ADD COLUMN     "fcmToken" TEXT,
ADD COLUMN     "fcmTokenUpdatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_preferences_userId_idx" ON "notification_preferences"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_userId_kind_key" ON "notification_preferences"("userId", "kind");

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
