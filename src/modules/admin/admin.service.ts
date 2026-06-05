import { Injectable, NotFoundException } from '@nestjs/common';
import { ProductQueryDto } from '../products/dto/product-query.dto';
import { ProductsService } from '../products/products.service';
import { getPagination, paginated } from '../../common/utils/pagination';
import { AdminRepository } from './admin.repository';
import { AdminUsersQueryDto } from './dto/admin-query.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly adminRepository: AdminRepository,
    private readonly productsService: ProductsService
  ) {}

  async listUsers(query: AdminUsersQueryDto) {
    const { skip, take, page, limit } = getPagination(query.page, query.limit);
    const [total, users] = await this.adminRepository.listUsers({
      skip,
      take,
      search: query.search,
      role: query.role
    });

    return paginated(users, total, page, limit);
  }

  updateUserRole(id: string, dto: UpdateUserRoleDto) {
    return this.adminRepository.updateUserRole(id, dto.role);
  }

  updateUserStatus(id: string, dto: UpdateUserStatusDto) {
    return this.adminRepository.updateUserStatus(id, dto.isActive);
  }

  listProducts(query: ProductQueryDto) {
    return this.productsService.listProducts(query, true);
  }

  async listOrders(query: { page?: number; limit?: number }) {
    const { skip, take, page, limit } = getPagination(query.page, query.limit);
    const [total, orders] = await this.adminRepository.listOrders(skip, take);

    return paginated(orders.map((order) => this.serializeOrder(order)), total, page, limit);
  }

  async getOrder(id: string) {
    const order = await this.adminRepository.findOrder(id);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.serializeOrder(order);
  }

  async updateOrderStatus(id: string, dto: UpdateOrderStatusDto) {
    return this.serializeOrder(
      await this.adminRepository.updateOrderStatus(id, dto.status)
    );
  }

  async salesStats() {
    const [stats, recentPaidOrders] = await Promise.all([
      this.adminRepository.salesStats(),
      this.adminRepository.recentPaidOrders()
    ]);

    return {
      paidOrders: stats._count.id,
      subtotal: Number(stats._sum.subtotal ?? 0),
      discounts: Number(stats._sum.discountTotal ?? 0),
      revenue: Number(stats._sum.grandTotal ?? 0),
      recentPaidOrders: recentPaidOrders.map((order) => ({
        ...order,
        grandTotal: Number(order.grandTotal)
      }))
    };
  }

  async topProducts(limit = 10) {
    const products = await this.adminRepository.topProducts(limit);

    return products.map((product) => ({
      productId: product.productId,
      productName: product.productName,
      sku: product.sku,
      quantitySold: product._sum.quantity ?? 0,
      revenue: Number(product._sum.lineTotal ?? 0)
    }));
  }

  private serializeOrder(order: any) {
    return {
      ...order,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      taxTotal: Number(order.taxTotal),
      shippingTotal: Number(order.shippingTotal),
      grandTotal: Number(order.grandTotal),
      items: order.items?.map((item: any) => ({
        ...item,
        unitPrice: Number(item.unitPrice),
        lineTotal: Number(item.lineTotal)
      })),
      payments: order.payments?.map((payment: any) => ({
        ...payment,
        amount: Number(payment.amount),
        refundedAmount: Number(payment.refundedAmount)
      }))
    };
  }
}
