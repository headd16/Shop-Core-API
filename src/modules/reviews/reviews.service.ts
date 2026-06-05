import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { ProductsRepository } from '../products/products.repository';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewsRepository } from './reviews.repository';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly reviewsRepository: ReviewsRepository,
    private readonly productsRepository: ProductsRepository
  ) {}

  async create(productId: string, userId: string, dto: CreateReviewDto) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const existing = await this.reviewsRepository.findUserReview(userId, product.id);

    if (existing) {
      throw new ConflictException('You already reviewed this product');
    }

    const purchaseCount = await this.reviewsRepository.hasPurchasedProduct(
      userId,
      product.id
    );

    return this.reviewsRepository.createReview({
      userId,
      productId: product.id,
      rating: dto.rating,
      comment: dto.comment,
      verifiedPurchase: purchaseCount > 0
    });
  }

  async update(reviewId: string, userId: string, dto: UpdateReviewDto) {
    const review = await this.reviewsRepository.findById(reviewId);

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.userId !== userId) {
      throw new ForbiddenException('You can only update your own review');
    }

    await this.reviewsRepository.updateReview(reviewId, userId, dto);
    return this.reviewsRepository.findById(reviewId);
  }

  async delete(reviewId: string, userId: string) {
    const result = await this.reviewsRepository.deleteReview(reviewId, userId);

    if (result.count === 0) {
      throw new NotFoundException('Review not found');
    }

    return { deleted: true };
  }

  async listForProduct(productId: string) {
    const product = await this.productsRepository.findProductByIdOrSlug(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const [reviews, summary] = await Promise.all([
      this.reviewsRepository.listForProduct(product.id),
      this.reviewsRepository.ratingSummary(product.id)
    ]);

    return {
      averageRating: summary._avg.rating ? Number(summary._avg.rating.toFixed(2)) : 0,
      reviewCount: summary._count.rating,
      reviews
    };
  }
}
