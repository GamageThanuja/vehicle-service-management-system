-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN     "voided" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "VehicleModel" (
    "id" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,

    CONSTRAINT "VehicleModel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VehicleModel_make_idx" ON "VehicleModel"("make");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleModel_make_model_key" ON "VehicleModel"("make", "model");
