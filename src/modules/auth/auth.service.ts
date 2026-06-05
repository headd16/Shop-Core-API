import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { daysFromNow, generateOpaqueToken, hashToken, minutesFromNow } from '../../common/utils/tokens';
import { UsersRepository } from '../users/users.repository';
import { AuthRepository } from './auth.repository';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto, ResetPasswordDto, VerifyEmailDto } from './dto/token.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly usersRepository: UsersRepository,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    const existing = await this.usersRepository.findByEmail(email);

    if (existing && !existing.deletedAt) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(
      dto.password,
      this.config.get<number>('BCRYPT_ROUNDS', 12)
    );
    const user = await this.usersRepository.create({
      email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName
    });
    const verificationToken = await this.issueEmailVerificationToken(user.id);

    return {
      user,
      verificationToken: this.exposeDevToken(verificationToken)
    };
  }

  async login(dto: LoginDto) {
    const user = await this.usersRepository.findByEmail(dto.email.toLowerCase());

    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.issueTokenPair(user.id, user.email, user.role);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        verifiedAt: user.verifiedAt
      },
      ...tokens
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const tokenHash = hashToken(dto.refreshToken);
    const savedToken = await this.authRepository.findRefreshToken(tokenHash);

    if (
      !savedToken ||
      savedToken.revokedAt ||
      savedToken.expiresAt < new Date() ||
      !savedToken.user.isActive ||
      savedToken.user.deletedAt
    ) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    await this.authRepository.revokeRefreshToken(tokenHash);

    return this.issueTokenPair(
      savedToken.user.id,
      savedToken.user.email,
      savedToken.user.role
    );
  }

  async logout(refreshToken: string) {
    await this.authRepository.revokeRefreshToken(hashToken(refreshToken));
    return { loggedOut: true };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const savedToken = await this.authRepository.findEmailVerificationToken(
      hashToken(dto.token)
    );

    if (!savedToken || savedToken.consumedAt || savedToken.expiresAt < new Date()) {
      throw new BadRequestException('Verification token is invalid or expired');
    }

    await this.usersRepository.markVerified(savedToken.userId);
    await this.authRepository.consumeEmailVerificationToken(savedToken.id);

    return { verified: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.usersRepository.findByEmail(dto.email.toLowerCase());

    if (!user || !user.isActive || user.deletedAt) {
      return { accepted: true };
    }

    const resetToken = generateOpaqueToken();
    await this.authRepository.createPasswordResetToken(
      user.id,
      hashToken(resetToken),
      minutesFromNow(30)
    );

    return {
      accepted: true,
      resetToken: this.exposeDevToken(resetToken)
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const savedToken = await this.authRepository.findPasswordResetToken(
      hashToken(dto.token)
    );

    if (!savedToken || savedToken.consumedAt || savedToken.expiresAt < new Date()) {
      throw new BadRequestException('Password reset token is invalid or expired');
    }

    const passwordHash = await bcrypt.hash(
      dto.newPassword,
      this.config.get<number>('BCRYPT_ROUNDS', 12)
    );

    await this.usersRepository.updatePassword(savedToken.userId, passwordHash);
    await this.authRepository.consumePasswordResetToken(savedToken.id);
    await this.authRepository.revokeUserRefreshTokens(savedToken.userId);

    return { reset: true };
  }

  private async issueTokenPair(userId: string, email: string, role: string) {
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, role },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m')
      }
    );
    const refreshToken = generateOpaqueToken();
    const refreshTtlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS', 30);

    await this.authRepository.createRefreshToken(
      userId,
      hashToken(refreshToken),
      daysFromNow(refreshTtlDays)
    );

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m')
    };
  }

  private async issueEmailVerificationToken(userId: string) {
    const token = generateOpaqueToken();

    await this.authRepository.createEmailVerificationToken(
      userId,
      hashToken(token),
      minutesFromNow(60 * 24)
    );

    return token;
  }

  private exposeDevToken(token: string) {
    return this.config.get<string>('NODE_ENV') === 'production' ? undefined : token;
  }
}
