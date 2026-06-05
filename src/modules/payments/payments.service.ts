import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentStatus, Prisma } from '@prisma/client';
import Stripe from 'stripe';
import { CreatePaymentIntentDto } from './dto/create-payment-intent.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import { PaymentsRepository } from './payments.repository';

@Injectable()
export class PaymentsService {
  private readonly stripe?: Stripe;

  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly config: ConfigService
  ) {
    const secretKey = config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = secretKey ? new Stripe(secretKey) : undefined;
  }

  async createPaymentIntent(userId: string, dto: CreatePaymentIntentDto) {
    const stripe = this.getStripe();
    const order = await this.paymentsRepository.findPayableOrder(dto.orderId, userId);

    if (!order) {
      throw new NotFoundException('Payable order not found');
    }

    if (Number(order.grandTotal) <= 0) {
      throw new BadRequestException('Order total must be greater than zero');
    }

    const currency = this.config.get<string>('STRIPE_CURRENCY', order.currency);
    const paymentIntent = await stripe.paymentIntents.create({
      amount: this.toSmallestCurrencyUnit(Number(order.grandTotal)),
      currency,
      metadata: {
        orderId: order.id,
        userId: order.userId,
        orderNumber: order.orderNumber
      },
      automatic_payment_methods: { enabled: true }
    });

    await this.paymentsRepository.upsertPayment({
      orderId: order.id,
      providerPaymentId: paymentIntent.id,
      amount: Number(order.grandTotal),
      currency,
      status: PaymentStatus.PENDING
    });
    await this.paymentsRepository.attachPaymentIntent(order.id, paymentIntent.id);

    return {
      paymentIntentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      amount: Number(order.grandTotal),
      currency
    };
  }

  async refund(dto: RefundPaymentDto) {
    const stripe = this.getStripe();
    const order = await this.paymentsRepository.findOrderForRefund(dto.orderId);

    if (!order || order.payments.length === 0) {
      throw new NotFoundException('Paid payment not found for order');
    }

    const payment = order.payments[0];
    const refundableAmount = Number(payment.amount) - Number(payment.refundedAmount);
    const refundAmount = dto.amount ?? refundableAmount;

    if (refundAmount <= 0 || refundAmount > refundableAmount) {
      throw new BadRequestException('Refund amount exceeds refundable payment balance');
    }

    if (!payment.providerPaymentId) {
      throw new InternalServerErrorException('Payment provider reference is missing');
    }

    const refund = await stripe.refunds.create({
      payment_intent: payment.providerPaymentId,
      amount: this.toSmallestCurrencyUnit(refundAmount)
    });
    const newRefundedAmount = Number((Number(payment.refundedAmount) + refundAmount).toFixed(2));
    const fullyRefunded = newRefundedAmount >= Number(payment.amount);

    await this.paymentsRepository.markRefunded(
      payment.id,
      order.id,
      newRefundedAmount,
      fullyRefunded
    );

    return {
      refundId: refund.id,
      amount: refundAmount,
      fullyRefunded
    };
  }

  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    const stripe = this.getStripe();
    const webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');

    if (!rawBody || !signature || !webhookSecret) {
      throw new BadRequestException('Stripe webhook signature configuration is missing');
    }

    const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    const existing = await this.paymentsRepository.findWebhookEvent(event.id);

    if (existing?.processed) {
      return { received: true, duplicate: true };
    }

    if (!existing) {
      await this.paymentsRepository.createWebhookEvent(
        event.id,
        event.type,
        JSON.parse(JSON.stringify(event)) as Prisma.InputJsonValue
      );
    }

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent;
      await this.paymentsRepository.markPaymentSucceeded(
        intent.id,
        intent.metadata.orderId,
        this.fromSmallestCurrencyUnit(intent.amount_received),
        intent.currency
      );
    }

    if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object as Stripe.PaymentIntent;
      await this.paymentsRepository.markPaymentFailed(intent.id, intent.metadata.orderId);
    }

    if (event.type === 'charge.refunded') {
      const charge = event.data.object as Stripe.Charge;
      const paymentIntentId =
        typeof charge.payment_intent === 'string' ? charge.payment_intent : undefined;

      if (paymentIntentId) {
        const payment = await this.paymentsRepository.findPaymentByProviderPaymentId(
          paymentIntentId
        );

        if (payment) {
          await this.paymentsRepository.markRefunded(
            payment.id,
            payment.orderId,
            this.fromSmallestCurrencyUnit(charge.amount_refunded),
            charge.amount_refunded >= charge.amount
          );
        }
      }
    }

    await this.paymentsRepository.markWebhookProcessed(event.id);
    return { received: true };
  }

  private getStripe() {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }

    return this.stripe;
  }

  private toSmallestCurrencyUnit(amount: number) {
    return Math.round(amount * 100);
  }

  private fromSmallestCurrencyUnit(amount: number) {
    return Number((amount / 100).toFixed(2));
  }
}
