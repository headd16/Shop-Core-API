import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WishlistRepository {
  constructor(private readonly prisma: PrismaService) {}

  add(userId: string, productId: string) {
    return this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      update: {},
      create: { userId, productId },
      include: {
        product: {
          include: {
            images: { orderBy: { position: 'asc' } },
            inventory: true,
            category: true
          }
        }
      }
    });
  }

  remove(userId: string, productId: string) {
    return this.prisma.wishlistItem.deleteMany({
      where: { userId, productId }
    });
  }

  list(userId: string) {
    return this.prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          include: {
            images: { orderBy: { position: 'asc' } },
            inventory: true,
            category: true
          }
        }
      }
    });
  }

  async recordView(userId: string, productId: string) {
    return this.prisma.$transaction(async (tx) => {
      const viewed = await tx.recentlyViewedProduct.upsert({
        where: { userId_productId: { userId, productId } },
        update: { viewedAt: new Date() },
        create: { userId, productId }
      });
      const oldViews = await tx.recentlyViewedProduct.findMany({
        where: { userId },
        orderBy: { viewedAt: 'desc' },
        skip: 20,
        select: { id: true }
      });

      if (oldViews.length > 0) {
        await tx.recentlyViewedProduct.deleteMany({
          where: { id: { in: oldViews.map((view) => view.id) } }
        });
      }

      return viewed;
    });
  }

  listRecentlyViewed(userId: string) {
    return this.prisma.recentlyViewedProduct.findMany({
      where: { userId },
      orderBy: { viewedAt: 'desc' },
      take: 20,
      include: {
        product: {
          include: {
            images: { orderBy: { position: 'asc' } },
            inventory: true,
            category: true
          }
        }
      }
    });
  }
}
