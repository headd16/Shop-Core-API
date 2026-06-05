import { Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductSort } from './dto/product-query.dto';

export const productInclude = {
  category: true,
  inventory: true,
  images: { orderBy: { position: 'asc' as const } },
  reviews: { select: { rating: true } },
  _count: { select: { reviews: true, wishlistItems: true } }
} satisfies Prisma.ProductInclude;

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  createCategory(data: Prisma.CategoryCreateInput) {
    return this.prisma.category.create({ data });
  }

  updateCategory(id: string, data: Prisma.CategoryUpdateInput) {
    return this.prisma.category.update({ where: { id }, data });
  }

  deleteCategory(id: string) {
    return this.prisma.category.delete({ where: { id } });
  }

  findCategoryById(id: string) {
    return this.prisma.category.findUnique({ where: { id } });
  }

  findCategoryBySlug(slug: string) {
    return this.prisma.category.findUnique({ where: { slug } });
  }

  listCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ parentId: 'asc' }, { name: 'asc' }]
    });
  }

  countProductsInCategory(categoryId: string) {
    return this.prisma.product.count({ where: { categoryId, deletedAt: null } });
  }

  createProduct(data: Prisma.ProductCreateInput) {
    return this.prisma.product.create({
      data,
      include: productInclude
    });
  }

  async updateProduct(id: string, data: Prisma.ProductUpdateInput, replaceImages?: Prisma.ProductImageCreateWithoutProductInput[]) {
    return this.prisma.$transaction(async (tx) => {
      if (replaceImages) {
        await tx.productImage.deleteMany({ where: { productId: id } });
      }

      return tx.product.update({
        where: { id },
        data: {
          ...data,
          images: replaceImages
            ? {
                create: replaceImages
              }
            : undefined
        },
        include: productInclude
      });
    });
  }

  archiveProduct(id: string) {
    return this.prisma.product.update({
      where: { id },
      data: {
        status: ProductStatus.ARCHIVED,
        deletedAt: new Date()
      },
      include: productInclude
    });
  }

  findProductByIdOrSlug(idOrSlug: string, includeArchived = false) {
    const identityFilters: Prisma.ProductWhereInput[] = this.isUuid(idOrSlug)
      ? [{ id: idOrSlug }, { slug: idOrSlug }]
      : [{ slug: idOrSlug }];

    return this.prisma.product.findFirst({
      where: {
        OR: identityFilters,
        deletedAt: includeArchived ? undefined : null,
        status: includeArchived ? undefined : ProductStatus.ACTIVE
      },
      include: productInclude
    });
  }

  findProductForAdmin(id: string) {
    return this.prisma.product.findUnique({
      where: { id },
      include: productInclude
    });
  }

  async listProducts(params: {
    skip: number;
    take: number;
    search?: string;
    categoryId?: string;
    categorySlug?: string;
    minPrice?: number;
    maxPrice?: number;
    status?: ProductStatus;
    sort?: ProductSort;
    includeArchived?: boolean;
  }) {
    const where: Prisma.ProductWhereInput = {
      deletedAt: params.includeArchived ? undefined : null,
      status: params.status ?? (params.includeArchived ? undefined : ProductStatus.ACTIVE),
      categoryId: params.categoryId,
      category: params.categorySlug ? { slug: params.categorySlug } : undefined,
      price:
        params.minPrice !== undefined || params.maxPrice !== undefined
          ? {
              gte: params.minPrice,
              lte: params.maxPrice
            }
          : undefined,
      OR: params.search
        ? [
            { name: { contains: params.search, mode: 'insensitive' } },
            { description: { contains: params.search, mode: 'insensitive' } },
            { sku: { contains: params.search, mode: 'insensitive' } }
          ]
        : undefined
    };

    const orderBy = this.resolveSort(params.sort);

    return this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy,
        include: productInclude
      })
    ]);
  }

  private resolveSort(sort?: ProductSort): Prisma.ProductOrderByWithRelationInput {
    switch (sort) {
      case ProductSort.PriceAsc:
        return { price: 'asc' };
      case ProductSort.PriceDesc:
        return { price: 'desc' };
      case ProductSort.NameAsc:
        return { name: 'asc' };
      case ProductSort.Newest:
      default:
        return { createdAt: 'desc' };
    }
  }

  private isUuid(value: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    );
  }
}
