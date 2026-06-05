import { Injectable, NotFoundException } from '@nestjs/common';
import { ProductsRepository } from '../products/products.repository';
import { WishlistRepository } from './wishlist.repository';

@Injectable()
export class WishlistService {
  constructor(
    private readonly wishlistRepository: WishlistRepository,
    private readonly productsRepository: ProductsRepository
  ) {}

  async add(userId: string, productId: string) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.wishlistRepository.add(userId, product.id);
  }

  async remove(userId: string, productId: string) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);
    const result = await this.wishlistRepository.remove(
      userId,
      product?.id ?? productId
    );
    return { removed: result.count > 0 };
  }

  list(userId: string) {
    return this.wishlistRepository.list(userId);
  }

  async recordRecentlyViewed(userId: string, productId: string) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.wishlistRepository.recordView(userId, product.id);
  }

  listRecentlyViewed(userId: string) {
    return this.wishlistRepository.listRecentlyViewed(userId);
  }
}
