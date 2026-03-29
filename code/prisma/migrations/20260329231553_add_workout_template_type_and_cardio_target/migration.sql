-- AlterTable
ALTER TABLE "workout_templates" ADD COLUMN     "type" "WorkoutType" NOT NULL DEFAULT 'GYM';

-- CreateTable
CREATE TABLE "cardio_template_targets" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "duration" INTEGER,
    "distance" DOUBLE PRECISION,
    "distanceUnit" TEXT,
    "caloriesBurned" INTEGER,
    "avgHeartRate" INTEGER,
    "laps" INTEGER,
    "poolSize" INTEGER,
    "strokeType" TEXT,
    "pace" DOUBLE PRECISION,
    "elevationGain" DOUBLE PRECISION,
    "avgSpeed" DOUBLE PRECISION,
    "maxSpeed" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cardio_template_targets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cardio_template_targets_templateId_key" ON "cardio_template_targets"("templateId");

-- CreateIndex
CREATE INDEX "workout_templates_type_idx" ON "workout_templates"("type");

-- AddForeignKey
ALTER TABLE "cardio_template_targets" ADD CONSTRAINT "cardio_template_targets_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "workout_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
