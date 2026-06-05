import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { getPagination, paginated } from '../../common/utils/pagination';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductImageDto } from './dto/product-image.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsRepository } from './products.repository';

@Injectable()
export class ProductsService {
  constructor(private readonly productsRepository: ProductsRepository) {}

  async createCategory(dto: CreateCategoryDto) {
    const slug = dto.slug ?? this.slugify(dto.name);
    const existing = await this.productsRepository.findCategoryBySlug(slug);

    if (existing) {
      throw new ConflictException('Category slug already exists');
    }

    if (dto.parentId) {
      const parent = await this.productsRepository.findCategoryById(dto.parentId);
      if (!parent) {
        throw new NotFoundException('Parent category not found');
      }
    }

    return this.productsRepository.createCategory({
      name: dto.name,
      slug,
      description: dto.description,
      parent: dto.parentId ? { connect: { id: dto.parentId } } : undefined
    });
  }

  listCategories() {
    return this.productsRepository.listCategories();
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    await this.ensureCategory(id);

    return this.productsRepository.updateCategory(id, {
      name: dto.name,
      slug: dto.slug,
      description: dto.description,
      parent: dto.parentId ? { connect: { id: dto.parentId } } : undefined
    });
  }

  async deleteCategory(id: string) {
    await this.ensureCategory(id);
    const productsCount = await this.productsRepository.countProductsInCategory(id);

    if (productsCount > 0) {
      throw new ConflictException('Cannot delete a category that still has products');
    }

    return this.productsRepository.deleteCategory(id);
  }

  async createProduct(dto: CreateProductDto) {
    await this.ensureCategory(dto.categoryId);

    try {
      return this.serializeProduct(
        await this.productsRepository.createProduct({
          sku: dto.sku,
          name: dto.name,
          slug: dto.slug ?? this.slugify(dto.name),
          description: dto.description,
          price: dto.price,
          compareAtPrice: dto.compareAtPrice,
          status: dto.status ?? ProductStatus.DRAFT,
          category: { connect: { id: dto.categoryId } },
          images: this.mapImages(dto.images).length
            ? { create: this.mapImages(dto.images) }
            : undefined,
          inventory: {
            create: {
              quantity: dto.stockQuantity ?? 0,
              lowStockThreshold: dto.lowStockThreshold ?? 5
            }
          }
        })
      );
    } catch (error) {
      if (this.isUniqueConstraint(error)) {
        throw new ConflictException('Product SKU or slug already exists');
      }
      throw error;
    }
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    await this.ensureProductForAdmin(id);

    try {
      const images = dto.images ? this.mapImages(dto.images) : undefined;
      const product = await this.productsRepository.updateProduct(
        id,
        {
          sku: dto.sku,
          name: dto.name,
          slug: dto.slug,
          description: dto.description,
          price: dto.price,
          compareAtPrice: dto.compareAtPrice,
          status: dto.status,
          category: dto.categoryId ? { connect: { id: dto.categoryId } } : undefined,
          inventory:
            dto.stockQuantity !== undefined || dto.lowStockThreshold !== undefined
              ? {
                  upsert: {
                    update: {
                      quantity: dto.stockQuantity,
                      lowStockThreshold: dto.lowStockThreshold
                    },
                    create: {
                      quantity: dto.stockQuantity ?? 0,
                      lowStockThreshold: dto.lowStockThreshold ?? 5
                    }
                  }
                }
              : undefined
        },
        images
      );

      return this.serializeProduct(product);
    } catch (error) {
      if (this.isUniqueConstraint(error)) {
        throw new ConflictException('Product SKU or slug already exists');
      }
      throw error;
    }
  }

  async archiveProduct(id: string) {
    await this.ensureProductForAdmin(id);
    return this.serializeProduct(await this.productsRepository.archiveProduct(id));
  }

  async getProduct(idOrSlug: string) {
    const product = await this.productsRepository.findProductByIdOrSlug(idOrSlug);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.serializeProduct(product);
  }

  async listProducts(query: ProductQueryDto, includeArchived = false) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    const { skip, take, page, limit } = getPagination(query.page, query.limit);
    const [total, products] = await this.productsRepository.listProducts({
      skip,
      take,
      search: query.search,
      categoryId: query.categoryId,
      categorySlug: query.categorySlug,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      status: query.status,
      sort: query.sort,
      includeArchived
    });

    return paginated(products.map((product) => this.serializeProduct(product)), total, page, limit);
  }

  private async ensureCategory(id: string) {
    const category = await this.productsRepository.findCategoryById(id);

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  private async ensureProductForAdmin(id: string) {
    const product = await this.productsRepository.findProductForAdmin(id);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  private mapImages(images?: ProductImageDto[]) {
    return (
      images?.map((image, index) => ({
        url: image.url,
        alt: image.alt,
        position: image.position ?? index
      })) ?? []
    );
  }

  private serializeProduct(product: any) {
    const ratings = product.reviews?.map((review: { rating: number }) => review.rating) ?? [];
    const averageRating =
      ratings.length > 0
        ? Number((ratings.reduce((sum: number, rating: number) => sum + rating, 0) / ratings.length).toFixed(2))
        : 0;
    const { reviews, ...rest } = product;

    return {
      ...rest,
      price: Number(product.price),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      averageRating,
      reviewCount: product._count?.reviews ?? ratings.length,
      wishlistCount: product._count?.wishlistItems ?? 0
    };
  }

  private slugify(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private isUniqueConstraint(error: unknown) {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }
}
