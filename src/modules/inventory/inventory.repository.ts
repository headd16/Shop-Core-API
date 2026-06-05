import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByProductId(productId: string) {
    return this.prisma.inventory.findUnique({
      where: { productId },
      include: { product: true }
    });
  }

  async updateStock(productId: string, quantity: number, lowStockThreshold?: number) {
    return this.prisma.inventory.upsert({
      where: { productId },
      update: {
        quantity,
        lowStockThreshold
      },
      create: {
        productId,
        quantity,
        lowStockThreshold: lowStockThreshold ?? 5
      },
      include: { product: true }
    });
  }

  listLowStock() {
    return this.prisma.inventory.findMany({
      where: {
        product: {
          deletedAt: null
        }
      },
      include: {
        product: {
          include: {
            images: { orderBy: { position: 'asc' } },
            category: true
          }
        }
      },
      orderBy: { quantity: 'asc' }
    });
  }
}
