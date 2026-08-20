-- Split the ambiguous "brand"/"category" columns into explicit classification fields.
-- RENAME (not drop/add) so existing values survive: `category` held the item type and
-- `brand` mixed item makers (Bosch) with vehicle makes (Toyota).
ALTER TABLE "InventoryItem" RENAME COLUMN "category" TO "itemType";
ALTER TABLE "InventoryItem" RENAME COLUMN "brand" TO "itemBrand";

-- New: which vehicles the part fits.
ALTER TABLE "InventoryItem" ADD COLUMN "vehicleType" TEXT;
ALTER TABLE "InventoryItem" ADD COLUMN "vehicleBrand" TEXT;

-- Re-point the index and add one per new filter column.
DROP INDEX IF EXISTS "InventoryItem_category_idx";
CREATE INDEX "InventoryItem_itemType_idx" ON "InventoryItem"("itemType");
CREATE INDEX "InventoryItem_itemBrand_idx" ON "InventoryItem"("itemBrand");
CREATE INDEX "InventoryItem_vehicleType_idx" ON "InventoryItem"("vehicleType");
CREATE INDEX "InventoryItem_vehicleBrand_idx" ON "InventoryItem"("vehicleBrand");
