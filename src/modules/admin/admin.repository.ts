import { Injectable } from '@nestjs/common';
import { OrderStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  listUsers(params: { skip: number; take: number; search?: string; role?: Role }) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      role: params.role,
      OR: params.search
        ? [
            { email: { contains: params.search, mode: 'insensitive' } },
            { firstName: { contains: params.search, mode: 'insensitive' } },
            { lastName: { contains: params.search, mode: 'insensitive' } }
          ]
        : undefined
    };

    return this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          verifiedAt: true,
          createdAt: true
        }
      })
    ]);
  }

  updateUserRole(id: string, role: Role) {
    return this.prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true
      }
    });
  }

  updateUserStatus(id: string, isActive: boolean) {
    return this.prisma.user.update({
      where: { id },
      data: {
        isActive,
        deletedAt: isActive ? null : new Date()
      },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        deletedAt: true
      }
    });
  }

  listOrders(skip: number, take: number) {
    return this.prisma.$transaction([
      this.prisma.order.count(),
      this.prisma.order.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          items: true,
          payments: true
        }
      })
    ]);
  }

  findOrder(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        items: true,
        payments: true,
        coupon: true
      }
    });
  }

  updateOrderStatus(id: string, status: OrderStatus) {
    return this.prisma.order.update({
      where: { id },
      data: { status },
      include: {
        user: { select: { id: true, email: true } },
        items: true,
        payments: true
      }
    });
  }

  salesStats() {
    return this.prisma.order.aggregate({
      where: { paymentStatus: 'PAID' },
      _count: { id: true },
      _sum: {
        subtotal: true,
        discountTotal: true,
        grandTotal: true
      }
    });
  }

  recentPaidOrders() {
    return this.prisma.order.findMany({
      where: { paymentStatus: 'PAID' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        orderNumber: true,
        grandTotal: true,
        createdAt: true
      }
    });
  }

  async topProducts(limit: number) {
    const grouped = await this.prisma.orderItem.groupBy({
      by: ['productId', 'productName', 'sku'],
      where: {
        order: {
          paymentStatus: 'PAID'
        }
      },
      _sum: {
        quantity: true,
        lineTotal: true
      },
      orderBy: {
        _sum: {
          quantity: 'desc'
        }
      },
      take: limit
    });

    return grouped;
  }
}
