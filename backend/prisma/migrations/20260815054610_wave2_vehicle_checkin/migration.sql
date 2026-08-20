-- CreateTable
CREATE TABLE "VehicleCheckIn" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "workOrderId" TEXT,
    "odometer" INTEGER,
    "fuelLevel" INTEGER NOT NULL DEFAULT 0,
    "spareWheel" BOOLEAN NOT NULL DEFAULT false,
    "jack" BOOLEAN NOT NULL DEFAULT false,
    "toolKit" BOOLEAN NOT NULL DEFAULT false,
    "audioSystem" BOOLEAN NOT NULL DEFAULT false,
    "dashCamera" BOOLEAN NOT NULL DEFAULT false,
    "floorMats" BOOLEAN NOT NULL DEFAULT false,
    "existingDamages" TEXT,
    "notes" TEXT,
    "customerName" TEXT,
    "signatureData" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckInPhoto" (
    "id" TEXT NOT NULL,
    "checkInId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "caption" TEXT,
    "markerX" DOUBLE PRECISION,
    "markerY" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckInPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehicleCheckIn_code_key" ON "VehicleCheckIn"("code");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleCheckIn_workOrderId_key" ON "VehicleCheckIn"("workOrderId");

-- CreateIndex
CREATE INDEX "VehicleCheckIn_vehicleId_idx" ON "VehicleCheckIn"("vehicleId");

-- CreateIndex
CREATE INDEX "CheckInPhoto_checkInId_idx" ON "CheckInPhoto"("checkInId");

-- AddForeignKey
ALTER TABLE "VehicleCheckIn" ADD CONSTRAINT "VehicleCheckIn_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleCheckIn" ADD CONSTRAINT "VehicleCheckIn_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInPhoto" ADD CONSTRAINT "CheckInPhoto_checkInId_fkey" FOREIGN KEY ("checkInId") REFERENCES "VehicleCheckIn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
