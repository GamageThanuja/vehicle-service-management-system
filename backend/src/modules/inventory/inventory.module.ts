import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryImportService } from './inventory-import.service';
import { InventoryService } from './inventory.service';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, InventoryImportService],
  exports: [InventoryService],
})
export class InventoryModule {}
