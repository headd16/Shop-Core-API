import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Coupon, DiscountType, OrderStatus, PaymentStatus, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserOrder(userId: string, orderId: string) {
    return this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: this.orderInclude()
    });
  }

  findOrder(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.orderInclude()
    });
  }

  listUserOrders(userId: string, skip: number, take: number) {
    const where = { userId };
    return this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: this.orderInclude()
      })
    ]);
  }

  async createFromCart(userId: string, couponCode?: string) {
    return this.prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { userId },
        include: {
          items: {
            include: {
              product: {
                include: {
                  inventory: true,
                  images: { orderBy: { position: 'asc' } }
                }
              }
            }
          }
        }
      });

      if (!cart || cart.items.length === 0) {
        throw new BadRequestException('Cart is empty');
      }

      for (const item of cart.items) {
        if (
          item.product.status !== ProductStatus.ACTIVE ||
          item.product.deletedAt ||
          !item.product.inventory
        ) {
          throw new BadRequestException(`Product ${item.product.sku} is not available`);
        }
      }

      const subtotal = Number(
        cart.items
          .reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0)
          .toFixed(2)
      );
      let coupon: Coupon | null = null;
      let discountTotal = 0;

      if (couponCode) {
        coupon = await tx.coupon.findUnique({
          where: { code: couponCode.toUpperCase() }
        });

        if (!coupon) {
          throw new NotFoundException('Coupon not found');
        }

        this.assertCouponUsable(coupon, subtotal);
        discountTotal = this.calculateDiscount(coupon, subtotal);

        if (coupon.usageLimit !== null) {
          const updated = await tx.coupon.updateMany({
            where: {
              id: coupon.id,
              usedCount: { lt: coupon.usageLimit }
            },
            data: { usedCount: { increment: 1 } }
          });

          if (updated.count === 0) {
            throw new ConflictException('Coupon usage limit reached');
          }
        } else {
          await tx.coupon.update({
            where: { id: coupon.id },
            data: { usedCount: { increment: 1 } }
          });
        }
      }

      for (const item of cart.items) {
        const stockUpdate = await tx.inventory.updateMany({
          where: {
            productId: item.productId,
            quantity: { gte: item.quantity }
          },
          data: {
            quantity: { decrement: item.quantity }
          }
        });

        if (stockUpdate.count === 0) {
          throw new ConflictException(`Insufficient stock for ${item.product.sku}`);
        }
      }

      const grandTotal = Number((subtotal - discountTotal).toFixed(2));
      const order = await tx.order.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          userId,
          subtotal,
          discountTotal,
          grandTotal,
          couponId: coupon?.id,
          items: {
            create: cart.items.map((item) => {
              const unitPrice = Number(item.product.price);
              return {
                productId: item.productId,
                productName: item.product.name,
                sku: item.product.sku,
                imageUrl: item.product.images[0]?.url,
                unitPrice,
                quantity: item.quantity,
                lineTotal: Number((unitPrice * item.quantity).toFixed(2))
              };
            })
          },
          couponRedemptions: coupon
            ? {
                create: {
                  couponId: coupon.id,
                  userId
                }
              }
            : undefined
        },
        include: this.orderInclude()
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return order;
    });
  }

  async cancelPendingOrder(orderId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, userId },
        include: { items: true }
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.status !== OrderStatus.PENDING) {
        throw new BadRequestException('Only pending orders can be cancelled by the customer');
      }

      for (const item of order.items) {
        if (item.productId) {
          await tx.inventory.updateMany({
            where: { productId: item.productId },
            data: { quantity: { increment: item.quantity } }
          });
        }
      }

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.FAILED
        },
        include: this.orderInclude()
      });
    });
  }

  updateStatus(orderId: string, status: OrderStatus) {
    return this.prisma.order.update({
      where: { id: orderId },
      data: { status },
      include: this.orderInclude()
    });
  }

  private assertCouponUsable(coupon: Coupon, subtotal: number) {
    if (!coupon.isActive) {
      throw new BadRequestException('Coupon is inactive');
    }

    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new BadRequestException('Coupon has expired');
    }

    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    if (coupon.minOrder !== null && subtotal < Number(coupon.minOrder)) {
      throw new BadRequestException('Order subtotal does not meet coupon minimum');
    }
  }

  private calculateDiscount(coupon: Coupon, subtotal: number) {
    const discount =
      coupon.type === DiscountType.PERCENTAGE
        ? (subtotal * Number(coupon.value)) / 100
        : Number(coupon.value);
    const capped =
      coupon.maxDiscount !== null ? Math.min(discount, Number(coupon.maxDiscount)) : discount;

    return Number(Math.min(capped, subtotal).toFixed(2));
  }

  private generateOrderNumber() {
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `GN-${Date.now()}-${suffix}`;
  }

  private orderInclude() {
    return {
      items: true,
      payments: true,
      coupon: true
    };
  }
}
