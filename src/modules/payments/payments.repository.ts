import { Injectable } from '@nestjs/common';
import { PaymentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPayableOrder(orderId: string, userId: string) {
    return this.prisma.order.findFirst({
      where: {
        id: orderId,
        userId,
        status: 'PENDING'
      },
      include: { payments: true }
    });
  }

  findOrderForRefund(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: {
          where: { status: PaymentStatus.PAID },
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });
  }

  findPaymentByProviderPaymentId(providerPaymentId: string) {
    return this.prisma.payment.findUnique({
      where: { providerPaymentId }
    });
  }

  upsertPayment(data: {
    orderId: string;
    providerPaymentId: string;
    amount: number;
    currency: string;
    status: PaymentStatus;
  }) {
    return this.prisma.payment.upsert({
      where: { providerPaymentId: data.providerPaymentId },
      update: {
        status: data.status,
        amount: data.amount,
        currency: data.currency
      },
      create: {
        orderId: data.orderId,
        providerPaymentId: data.providerPaymentId,
        amount: data.amount,
        currency: data.currency,
        status: data.status
      }
    });
  }

  attachPaymentIntent(orderId: string, paymentIntentId: string) {
    return this.prisma.order.update({
      where: { id: orderId },
      data: {
        stripePaymentIntentId: paymentIntentId,
        paymentStatus: PaymentStatus.PENDING
      }
    });
  }

  findWebhookEvent(eventId: string) {
    return this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId }
    });
  }

  createWebhookEvent(eventId: string, type: string, payload: Prisma.InputJsonValue) {
    return this.prisma.paymentWebhookEvent.create({
      data: { eventId, type, payload }
    });
  }

  markWebhookProcessed(eventId: string) {
    return this.prisma.paymentWebhookEvent.update({
      where: { eventId },
      data: { processed: true }
    });
  }

  markPaymentSucceeded(paymentIntentId: string, orderId: string, amount: number, currency: string) {
    return this.prisma.$transaction([
      this.prisma.payment.upsert({
        where: { providerPaymentId: paymentIntentId },
        update: { status: PaymentStatus.PAID, amount, currency },
        create: {
          orderId,
          providerPaymentId: paymentIntentId,
          amount,
          currency,
          status: PaymentStatus.PAID
        }
      }),
      this.prisma.order.update({
        where: { id: orderId },
        data: {
          status: 'PAID',
          paymentStatus: PaymentStatus.PAID,
          stripePaymentIntentId: paymentIntentId
        }
      })
    ]);
  }

  markPaymentFailed(paymentIntentId: string, orderId?: string) {
    const operations: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.payment.updateMany({
        where: { providerPaymentId: paymentIntentId },
        data: { status: PaymentStatus.FAILED }
      })
    ];

    if (orderId) {
      operations.push(
        this.prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.FAILED }
        })
      );
    }

    return this.prisma.$transaction(operations);
  }

  markRefunded(paymentId: string, orderId: string, refundedAmount: number, fullyRefunded: boolean) {
    return this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          refundedAmount,
          status: fullyRefunded ? PaymentStatus.REFUNDED : PaymentStatus.PAID
        }
      }),
      this.prisma.order.update({
        where: { id: orderId },
        data: fullyRefunded ? { paymentStatus: PaymentStatus.REFUNDED } : {}
      })
    ]);
  }
}
