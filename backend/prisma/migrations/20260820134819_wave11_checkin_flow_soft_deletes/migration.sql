-- AlterTable
ALTER TABLE "Inspection" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Mechanic" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "VehicleCheckIn" ADD COLUMN     "acknowledgementMethod" TEXT,
ADD COLUMN     "damageItems" JSONB,
ADD COLUMN     "extraAccessories" JSONB;
