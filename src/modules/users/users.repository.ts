import { Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const safeUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  verifiedAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.UserCreateInput) {
    return this.prisma.user.create({
      data,
      select: safeUserSelect
    });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });
  }

  findPublicById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: safeUserSelect
    });
  }

  findActiveAuthUser(id: string) {
    return this.prisma.user.findFirst({
      where: {
        id,
        isActive: true,
        deletedAt: null
      },
      select: {
        id: true,
        email: true,
        role: true
      }
    });
  }

  updateProfile(id: string, data: Prisma.UserUpdateInput) {
    return this.prisma.user.update({
      where: { id },
      data,
      select: safeUserSelect
    });
  }

  updatePassword(id: string, passwordHash: string) {
    return this.prisma.user.update({
      where: { id },
      data: { passwordHash },
      select: safeUserSelect
    });
  }

  markVerified(id: string) {
    return this.prisma.user.update({
      where: { id },
      data: { verifiedAt: new Date() },
      select: safeUserSelect
    });
  }

  softDelete(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });

      return tx.user.update({
        where: { id },
        data: {
          isActive: false,
          deletedAt: new Date()
        },
        select: safeUserSelect
      });
    });
  }

  list(params: {
    skip: number;
    take: number;
    role?: Role;
    search?: string;
  }) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      role: params.role,
      OR: params.search
        ? [
            { email: { contains: params.search, mode: 'insensitive' } },
            { firstName: { contains: params.search, mode: 'insensitive' } },
            { lastName: { contains: params.search, mode: 'insensitive' } }
          ]
        : undefined
    };

    return this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy: { createdAt: 'desc' },
        select: safeUserSelect
      })
    ]);
  }
}
