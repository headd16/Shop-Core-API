import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { UpdateStockDto } from './dto/update-stock.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('low-stock')
  lowStock() {
    return this.inventoryService.getLowStockAlerts();
  }

  @Get(':productId')
  getStock(@Param('productId') productId: string) {
    return this.inventoryService.getProductStock(productId);
  }

  @Patch(':productId')
  updateStock(@Param('productId') productId: string, @Body() dto: UpdateStockDto) {
    return this.inventoryService.updateStock(productId, dto);
  }
}
