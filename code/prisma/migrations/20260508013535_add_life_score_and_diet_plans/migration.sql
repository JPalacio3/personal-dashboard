-- CreateEnum
CREATE TYPE "DietPlan" AS ENUM ('BALANCED', 'KETO', 'MEDITERRANEAN', 'HIGH_PROTEIN', 'LOW_CARB', 'VEGAN', 'VEGETARIAN', 'CUSTOM');

-- AlterTable
ALTER TABLE "nutrition_goals" ADD COLUMN     "diet_plan" "DietPlan";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "active_diet_plan" "DietPlan" NOT NULL DEFAULT 'BALANCED';

-- CreateTable
CREATE TABLE "life_scores" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "week_start" TIMESTAMP(3) NOT NULL,
    "score" INTEGER NOT NULL,
    "breakdown" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diet_plan_templates" (
    "id" TEXT NOT NULL,
    "plan" "DietPlan" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "daily_calories" INTEGER NOT NULL,
    "protein_percent" INTEGER NOT NULL,
    "carbs_percent" INTEGER NOT NULL,
    "fats_percent" INTEGER NOT NULL,
    "sample_meals" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "diet_plan_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "life_scores_user_id_week_start_idx" ON "life_scores"("user_id", "week_start");

-- CreateIndex
CREATE UNIQUE INDEX "life_scores_user_id_week_start_key" ON "life_scores"("user_id", "week_start");

-- CreateIndex
CREATE UNIQUE INDEX "diet_plan_templates_plan_key" ON "diet_plan_templates"("plan");

-- AddForeignKey
ALTER TABLE "life_scores" ADD CONSTRAINT "life_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
