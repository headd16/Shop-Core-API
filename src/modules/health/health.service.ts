import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async check() {
    const database = await this.checkDatabase();
    const cache = await this.checkRedis();

    return {
      status: database === 'up' && cache === 'up' ? 'ok' : 'degraded',
      services: {
        database,
        redis: cache
      },
      checkedAt: new Date().toISOString()
    };
  }

  private async checkDatabase() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'up';
    } catch {
      return 'down';
    }
  }

  private async checkRedis() {
    try {
      await this.redis.raw.ping();
      return 'up';
    } catch {
      return 'down';
    }
  }
}
