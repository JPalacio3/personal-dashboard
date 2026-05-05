-- AlterTable
ALTER TABLE "cardio_sessions" ADD COLUMN     "gps_trace" JSONB,
ADD COLUMN     "max_heart_rate" INTEGER;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "max_heart_rate" INTEGER,
ADD COLUMN     "resting_heart_rate" INTEGER;

-- CreateTable
CREATE TABLE "cardio_splits" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "split_number" INTEGER NOT NULL,
    "distance" DOUBLE PRECISION NOT NULL,
    "duration" INTEGER NOT NULL,
    "pace" DOUBLE PRECISION,
    "avg_heart_rate" INTEGER,
    "elevation_gain" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cardio_splits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cardio_heart_rate_zones" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "zone" INTEGER NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "percentage_in_zone" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "cardio_heart_rate_zones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cardio_splits_session_id_split_number_idx" ON "cardio_splits"("session_id", "split_number");

-- CreateIndex
CREATE INDEX "cardio_heart_rate_zones_session_id_idx" ON "cardio_heart_rate_zones"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "cardio_heart_rate_zones_session_id_zone_key" ON "cardio_heart_rate_zones"("session_id", "zone");

-- AddForeignKey
ALTER TABLE "cardio_splits" ADD CONSTRAINT "cardio_splits_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cardio_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cardio_heart_rate_zones" ADD CONSTRAINT "cardio_heart_rate_zones_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cardio_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
