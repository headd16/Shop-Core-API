import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProductsRepository } from '../products/products.repository';
import { RedisService } from '../redis/redis.service';
import { UpdateStockDto } from './dto/update-stock.dto';
import { InventoryRepository } from './inventory.repository';

@Injectable()
export class InventoryService {
  constructor(
    private readonly inventoryRepository: InventoryRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly redisService: RedisService,
    private readonly config: ConfigService
  ) {}

  async updateStock(productId: string, dto: UpdateStockDto) {
    const product = await this.productsRepository.findProductForAdmin(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const inventory = await this.inventoryRepository.updateStock(
      productId,
      dto.quantity,
      dto.lowStockThreshold
    );

    if (inventory.quantity <= inventory.lowStockThreshold) {
      await this.redisService.publish(
        this.config.get<string>('LOW_STOCK_ALERT_CHANNEL', 'inventory:low-stock'),
        {
          productId,
          sku: inventory.product.sku,
          quantity: inventory.quantity,
          threshold: inventory.lowStockThreshold
        }
      );
    }

    return inventory;
  }

  async getProductStock(productId: string) {
    const inventory = await this.inventoryRepository.findByProductId(productId);

    if (!inventory) {
      throw new NotFoundException('Inventory record not found');
    }

    return inventory;
  }

  async getLowStockAlerts() {
    const inventories = await this.inventoryRepository.listLowStock();
    return inventories.filter(
      (inventory) => inventory.quantity <= inventory.lowStockThreshold
    );
  }
}
