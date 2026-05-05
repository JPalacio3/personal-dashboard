-- AlterTable
ALTER TABLE "exercises" ADD COLUMN     "estimated_one_rm" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "one_rm_records" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "exercise_type_id" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "formula" TEXT NOT NULL,
    "achieved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_exercise_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "one_rm_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "one_rm_records_user_id_exercise_type_id_achieved_at_idx" ON "one_rm_records"("user_id", "exercise_type_id", "achieved_at");

-- AddForeignKey
ALTER TABLE "one_rm_records" ADD CONSTRAINT "one_rm_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_rm_records" ADD CONSTRAINT "one_rm_records_exercise_type_id_fkey" FOREIGN KEY ("exercise_type_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_rm_records" ADD CONSTRAINT "one_rm_records_source_exercise_id_fkey" FOREIGN KEY ("source_exercise_id") REFERENCES "exercises"("id") ON DELETE SET NULL ON UPDATE CASCADE;
