-- AlterTable
ALTER TABLE "users" ADD COLUMN     "height_cm" DOUBLE PRECISION,
ADD COLUMN     "target_weight_kg" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "water_intakes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount_ml" INTEGER NOT NULL,
    "source" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "water_intakes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "water_goals" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "daily_goal_ml" INTEGER NOT NULL DEFAULT 2000,
    "reminder_interval_hours" INTEGER NOT NULL DEFAULT 3,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "water_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "body_measurements" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "weight_kg" DOUBLE PRECISION,
    "body_fat_percent" DOUBLE PRECISION,
    "waist_cm" DOUBLE PRECISION,
    "hip_cm" DOUBLE PRECISION,
    "chest_cm" DOUBLE PRECISION,
    "arm_cm" DOUBLE PRECISION,
    "thigh_cm" DOUBLE PRECISION,
    "neck_cm" DOUBLE PRECISION,
    "resting_heart_rate" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "body_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "water_intakes_user_id_date_idx" ON "water_intakes"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "water_goals_user_id_key" ON "water_goals"("user_id");

-- CreateIndex
CREATE INDEX "body_measurements_user_id_date_idx" ON "body_measurements"("user_id", "date");

-- CreateIndex
CREATE INDEX "body_measurements_user_id_deleted_at_idx" ON "body_measurements"("user_id", "deleted_at");

-- AddForeignKey
ALTER TABLE "water_intakes" ADD CONSTRAINT "water_intakes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_goals" ADD CONSTRAINT "water_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "body_measurements" ADD CONSTRAINT "body_measurements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
