-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AppointmentStatus" ADD VALUE 'CHECKED_IN';
ALTER TYPE "AppointmentStatus" ADD VALUE 'READY';
ALTER TYPE "AppointmentStatus" ADD VALUE 'DELIVERED';

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'MOBILE_PAYMENT';

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "bayId" TEXT;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "nic" TEXT;

-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "oemNumber" TEXT,
ADD COLUMN     "partNumber" TEXT;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "insuranceExpiry" TIMESTAMP(3),
ADD COLUMN     "insurancePolicyNo" TEXT,
ADD COLUMN     "insuranceProvider" TEXT;

-- AlterTable
ALTER TABLE "WorkOrder" ADD COLUMN     "bayId" TEXT;

-- CreateTable
CREATE TABLE "WorkshopBay" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'General Service',
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkshopBay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleDocument" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'OTHER',
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkshopBay_code_key" ON "WorkshopBay"("code");

-- CreateIndex
CREATE INDEX "WorkshopBay_branchId_idx" ON "WorkshopBay"("branchId");

-- CreateIndex
CREATE INDEX "VehicleDocument_vehicleId_idx" ON "VehicleDocument"("vehicleId");

-- AddForeignKey
ALTER TABLE "WorkshopBay" ADD CONSTRAINT "WorkshopBay_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleDocument" ADD CONSTRAINT "VehicleDocument_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_bayId_fkey" FOREIGN KEY ("bayId") REFERENCES "WorkshopBay"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_bayId_fkey" FOREIGN KEY ("bayId") REFERENCES "WorkshopBay"("id") ON DELETE SET NULL ON UPDATE CASCADE;
