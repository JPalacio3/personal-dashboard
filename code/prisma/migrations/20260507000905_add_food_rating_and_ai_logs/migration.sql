-- CreateEnum
CREATE TYPE "FoodRating" AS ENUM ('GREEN', 'YELLOW', 'RED');

-- AlterTable
ALTER TABLE "food_items" ADD COLUMN     "rating" "FoodRating",
ADD COLUMN     "rating_score" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "meal_ai_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "meal_id" TEXT,
    "input_type" TEXT NOT NULL,
    "input_url" TEXT,
    "input_text" TEXT,
    "ai_provider" TEXT NOT NULL,
    "ai_response" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meal_ai_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meal_ai_logs_user_id_status_created_at_idx" ON "meal_ai_logs"("user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "meal_ai_logs_meal_id_idx" ON "meal_ai_logs"("meal_id");

-- AddForeignKey
ALTER TABLE "meal_ai_logs" ADD CONSTRAINT "meal_ai_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_ai_logs" ADD CONSTRAINT "meal_ai_logs_meal_id_fkey" FOREIGN KEY ("meal_id") REFERENCES "meals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
