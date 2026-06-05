import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcrypt';
import { getPagination, paginated } from '../../common/utils/pagination';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly config: ConfigService
  ) {}

  async getProfile(userId: string) {
    const user = await this.usersRepository.findPublicById(userId);

    if (!user || !user.isActive) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.usersRepository.updateProfile(userId, dto);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersRepository.findByEmail(
      (await this.getProfile(userId)).email
    );

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);

    if (!matches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different');
    }

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      this.config.get<number>('BCRYPT_ROUNDS', 12)
    );

    return this.usersRepository.updatePassword(userId, passwordHash);
  }

  deleteAccount(userId: string) {
    return this.usersRepository.softDelete(userId);
  }

  async listUsers(query: { page?: number; limit?: number; search?: string }) {
    const { skip, take, page, limit } = getPagination(query.page, query.limit);
    const [total, users] = await this.usersRepository.list({
      skip,
      take,
      search: query.search
    });

    return paginated(users, total, page, limit);
  }
}
