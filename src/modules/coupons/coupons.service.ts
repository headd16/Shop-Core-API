import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { Coupon, DiscountType } from '@prisma/client';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { ValidateCouponDto } from './dto/validate-coupon.dto';
import { CouponsRepository } from './coupons.repository';

@Injectable()
export class CouponsService {
  constructor(private readonly couponsRepository: CouponsRepository) {}

  async create(dto: CreateCouponDto) {
    try {
      return this.couponsRepository.create({
        code: dto.code.toUpperCase(),
        type: dto.type,
        value: dto.value,
        minOrder: dto.minOrder,
        maxDiscount: dto.maxDiscount,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        usageLimit: dto.usageLimit,
        isActive: dto.isActive ?? true
      });
    } catch (error) {
      if (this.isUniqueConstraint(error)) {
        throw new ConflictException('Coupon code already exists');
      }
      throw error;
    }
  }

  list() {
    return this.couponsRepository.list();
  }

  async update(id: string, dto: UpdateCouponDto) {
    await this.ensureCoupon(id);

    return this.couponsRepository.update(id, {
      code: dto.code?.toUpperCase(),
      type: dto.type,
      value: dto.value,
      minOrder: dto.minOrder,
      maxDiscount: dto.maxDiscount,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      usageLimit: dto.usageLimit,
      isActive: dto.isActive
    });
  }

  async validate(dto: ValidateCouponDto) {
    const coupon = await this.couponsRepository.findByCode(dto.code);

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    this.assertUsable(coupon, dto.subtotal);

    return {
      coupon,
      discount: this.calculateDiscount(coupon, dto.subtotal)
    };
  }

  assertUsable(coupon: Coupon, subtotal: number) {
    if (!coupon.isActive) {
      throw new BadRequestException('Coupon is inactive');
    }

    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new BadRequestException('Coupon has expired');
    }

    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    if (coupon.minOrder !== null && subtotal < Number(coupon.minOrder)) {
      throw new BadRequestException('Order subtotal does not meet coupon minimum');
    }
  }

  calculateDiscount(coupon: Coupon, subtotal: number) {
    const rawDiscount =
      coupon.type === DiscountType.PERCENTAGE
        ? (subtotal * Number(coupon.value)) / 100
        : Number(coupon.value);
    const cappedDiscount =
      coupon.maxDiscount !== null
        ? Math.min(rawDiscount, Number(coupon.maxDiscount))
        : rawDiscount;

    return Number(Math.min(cappedDiscount, subtotal).toFixed(2));
  }

  private async ensureCoupon(id: string) {
    const coupon = await this.couponsRepository.findById(id);

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    return coupon;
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
