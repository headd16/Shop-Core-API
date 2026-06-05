import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReviewsRepository {
  constructor(private readonly prisma: PrismaService) {}

  hasPurchasedProduct(userId: string, productId: string) {
    return this.prisma.orderItem.count({
      where: {
        productId,
        order: {
          userId,
          status: { in: ['PAID', 'SHIPPED', 'DELIVERED'] }
        }
      }
    });
  }

  findUserReview(userId: string, productId: string) {
    return this.prisma.review.findUnique({
      where: { userId_productId: { userId, productId } }
    });
  }

  createReview(data: {
    userId: string;
    productId: string;
    rating: number;
    comment?: string;
    verifiedPurchase: boolean;
  }) {
    return this.prisma.review.create({
      data,
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true }
        }
      }
    });
  }

  updateReview(id: string, userId: string, data: { rating?: number; comment?: string }) {
    return this.prisma.review.updateMany({
      where: { id, userId },
      data
    });
  }

  findById(id: string) {
    return this.prisma.review.findUnique({ where: { id } });
  }

  deleteReview(id: string, userId: string) {
    return this.prisma.review.deleteMany({
      where: { id, userId }
    });
  }

  listForProduct(productId: string) {
    return this.prisma.review.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true }
        }
      }
    });
  }

  ratingSummary(productId: string) {
    return this.prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { rating: true }
    });
  }
}
