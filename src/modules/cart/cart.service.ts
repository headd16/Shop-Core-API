import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { ProductsRepository } from '../products/products.repository';
import { RedisService } from '../redis/redis.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CartRepository } from './cart.repository';

@Injectable()
export class CartService {
  constructor(
    private readonly cartRepository: CartRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly redisService: RedisService
  ) {}

  async getCart(userId: string) {
    const cacheKey = this.cacheKey(userId);
    const cached = await this.safeCacheGet(cacheKey);

    if (cached) {
      return cached;
    }

    const cart = await this.cartRepository.getOrCreate(userId);
    const payload = this.serializeCart(cart);
    await this.safeCacheSet(cacheKey, payload);

    return payload;
  }

  async addItem(userId: string, dto: AddCartItemDto) {
    const product = await this.productsRepository.findProductByIdOrSlug(dto.productId);

    if (!product || product.status !== ProductStatus.ACTIVE || product.deletedAt) {
      throw new NotFoundException('Product not found');
    }

    const available = product.inventory?.quantity ?? 0;
    const cart = await this.cartRepository.getOrCreate(userId);
    const existing = await this.cartRepository.findItem(cart.id, product.id);
    const requestedQuantity = (existing?.quantity ?? 0) + dto.quantity;

    if (requestedQuantity > available) {
      throw new BadRequestException('Requested quantity exceeds available stock');
    }

    await this.cartRepository.upsertItem(cart.id, product.id, dto.quantity);
    await this.safeCacheDel(this.cacheKey(userId));

    return this.getCart(userId);
  }

  async updateItem(userId: string, productId: string, dto: UpdateCartItemDto) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (dto.quantity > (product.inventory?.quantity ?? 0)) {
      throw new BadRequestException('Requested quantity exceeds available stock');
    }

    const cart = await this.cartRepository.getOrCreate(userId);
    const result = await this.cartRepository.updateItem(cart.id, product.id, dto.quantity);

    if (result.count === 0) {
      throw new NotFoundException('Cart item not found');
    }

    await this.safeCacheDel(this.cacheKey(userId));
    return this.getCart(userId);
  }

  async removeItem(userId: string, productId: string) {
    const cart = await this.cartRepository.getOrCreate(userId);
    const product = await this.productsRepository.findProductByIdOrSlug(productId);
    const result = await this.cartRepository.removeItem(
      cart.id,
      product?.id ?? productId
    );

    await this.safeCacheDel(this.cacheKey(userId));
    return { removed: result.count > 0 };
  }

  async clearCart(userId: string) {
    const cart = await this.cartRepository.getOrCreate(userId);
    await this.cartRepository.clear(cart.id);
    await this.safeCacheDel(this.cacheKey(userId));
    return this.getCart(userId);
  }

  private serializeCart(cart: any) {
    const items = cart.items.map((item: any) => {
      const unitPrice = Number(item.product.price);
      const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
      const availableStock = item.product.inventory?.quantity ?? 0;

      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
        availableStock,
        isAvailable:
          item.product.status === ProductStatus.ACTIVE &&
          !item.product.deletedAt &&
          availableStock >= item.quantity,
        product: {
          id: item.product.id,
          sku: item.product.sku,
          name: item.product.name,
          slug: item.product.slug,
          image: item.product.images[0]?.url ?? null,
          category: item.product.category?.name ?? null
        }
      };
    });
    const subtotal = Number(
      items.reduce((sum: number, item: { lineTotal: number }) => sum + item.lineTotal, 0).toFixed(2)
    );

    return {
      id: cart.id,
      userId: cart.userId,
      items,
      itemCount: items.reduce((sum: number, item: { quantity: number }) => sum + item.quantity, 0),
      subtotal,
      unavailableItems: items.filter((item: { isAvailable: boolean }) => !item.isAvailable)
    };
  }

  private cacheKey(userId: string) {
    return `cart:${userId}`;
  }

  private async safeCacheGet(key: string) {
    try {
      return await this.redisService.getJson(key);
    } catch {
      return null;
    }
  }

  private async safeCacheSet(key: string, value: unknown) {
    try {
      await this.redisService.setJson(key, value, 60);
    } catch {
      return undefined;
    }
  }

  private async safeCacheDel(key: string) {
    try {
      await this.redisService.del(key);
    } catch {
      return undefined;
    }
  }
}
