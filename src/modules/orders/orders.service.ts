import { Injectable, NotFoundException } from '@nestjs/common';
import { getPagination, paginated } from '../../common/utils/pagination';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrdersRepository } from './orders.repository';

@Injectable()
export class OrdersService {
  constructor(private readonly ordersRepository: OrdersRepository) {}

  async createFromCart(userId: string, dto: CreateOrderDto) {
    return this.serializeOrder(
      await this.ordersRepository.createFromCart(userId, dto.couponCode)
    );
  }

  async listUserOrders(userId: string, query: { page?: number; limit?: number }) {
    const { skip, take, page, limit } = getPagination(query.page, query.limit);
    const [total, orders] = await this.ordersRepository.listUserOrders(
      userId,
      skip,
      take
    );

    return paginated(orders.map((order) => this.serializeOrder(order)), total, page, limit);
  }

  async getUserOrder(userId: string, orderId: string) {
    const order = await this.ordersRepository.findUserOrder(userId, orderId);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.serializeOrder(order);
  }

  async cancelOrder(userId: string, orderId: string) {
    return this.serializeOrder(
      await this.ordersRepository.cancelPendingOrder(orderId, userId)
    );
  }

  serializeOrder(order: any) {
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
