import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const cartInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      product: {
        include: {
          inventory: true,
          images: { orderBy: { position: 'asc' as const } },
          category: true
        }
      }
    }
  }
};

@Injectable()
export class CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreate(userId: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: cartInclude
    });

    if (cart) {
      return cart;
    }

    return this.prisma.cart.create({
      data: { userId },
      include: cartInclude
    });
  }

  findByUserId(userId: string) {
    return this.prisma.cart.findUnique({
      where: { userId },
      include: cartInclude
    });
  }

  findItem(cartId: string, productId: string) {
    return this.prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId, productId } }
    });
  }

  upsertItem(cartId: string, productId: string, quantity: number) {
    return this.prisma.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      update: { quantity: { increment: quantity } },
      create: { cartId, productId, quantity }
    });
  }

  updateItem(cartId: string, productId: string, quantity: number) {
    return this.prisma.cartItem.updateMany({
      where: { cartId, productId },
      data: { quantity }
    });
  }

  removeItem(cartId: string, productId: string) {
    return this.prisma.cartItem.deleteMany({
      where: { cartId, productId }
    });
  }

  clear(cartId: string) {
    return this.prisma.cartItem.deleteMany({ where: { cartId } });
  }
}
