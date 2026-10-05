import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { OtpRequestDto } from './dto/otp-request.dto.js';
import { OtpVerifyDto } from './dto/otp-verify.dto.js';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../common/redis/redis.service.js';
import * as nodemailer from 'nodemailer';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createHash } from 'node:crypto';

@Injectable()
export class AuthService {
  private transporter: nodemailer.Transporter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get('SMTP_HOST'),
      port: Number(this.configService.get('SMTP_PORT')) || 587,
      auth: {
        user: this.configService.get('SMTP_USER'),
        pass: this.configService.get('SMTP_PASS'),
      },
    });
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    await this.prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash,
          profile: {
            create: {},
          },
        },
      });
    });

    await this.requestOtp({ email: dto.email });

    return { message: 'Registration successful. Please check your email for a verification code.' };
  }

  async login(dto: LoginDto, clientIp: string) {
    const accountKey = createHash('sha256').update(dto.email.trim().toLowerCase()).digest('hex');
    const ipKey = createHash('sha256').update(clientIp || 'unknown').digest('hex');
    const accountAttempts = await this.redisService.incrWithTtl(`login:account:${accountKey}`, 900);
    const ipAttempts = await this.redisService.incrWithTtl(`login:ip:${ipKey}`, 900);
    if (accountAttempts > 5 || ipAttempts > 30) {
      throw new HttpException(
        'Too many login attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException('Please verify your email before logging in');
    }

    const accessToken = this.generateAccessToken(user);
    const refreshToken = this.generateRefreshToken(user, dto.rememberMe);
    await Promise.all([
      this.redisService.del(`login:account:${accountKey}`),
      this.redisService.del(`login:ip:${ipKey}`),
    ]);
    const hasActiveRoadmap = await this.hasActiveRoadmap(user.id);

    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, fullName: user.fullName },
      hasActiveRoadmap,
    };
  }

  async hasActiveRoadmap(userId: string): Promise<boolean> {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
    });
    return !!roadmap;
  }

  async requestOtp(dto: OtpRequestDto) {
    const rateLimitKey = `otp_rate:${dto.email}`;
    const current = await this.redisService.incrWithTtl(rateLimitKey, 3600);
    if (current > 5) {
      throw new BadRequestException('Too many OTP requests. Please wait before trying again.');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = await bcrypt.hash(otp, 10);

    await this.redisService.set(`otp:${dto.email}`, hash, 300);

    const smtpConfigured = this.configService.get('SMTP_HOST');
    if (smtpConfigured) {
      await this.transporter.sendMail({
        from: this.configService.get('SMTP_FROM'),
        to: dto.email,
        subject: 'NextBracket — Verify Your Email',
        html: `
          <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #f8f8ff; border-radius: 12px;">
            <h2 style="color: #6C5CE7; margin-bottom: 8px;">NextBracket</h2>
            <p style="color: #1F2333; font-size: 16px;">Your verification code is:</p>
            <div style="background: #6C5CE7; color: #fff; font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 20px; border-radius: 8px; margin: 24px 0;">
              ${otp}
            </div>
            <p style="color: #6B7280; font-size: 14px;">This code expires in 5 minutes. Do not share it with anyone.</p>
          </div>
        `,
      });
    } else {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Email verification is not configured');
      }
      console.log(`[DEV] OTP for ${dto.email}: ${otp}`);
    }

    return { message: 'Verification code sent to your email' };
  }

  async verifyOtp(dto: OtpVerifyDto) {
    const hash = await this.redisService.get(`otp:${dto.email}`);
    if (!hash) {
      throw new BadRequestException('Verification code has expired or is invalid');
    }

    const isValid = await bcrypt.compare(dto.otp, hash);
    if (!isValid) {
      throw new BadRequestException('Invalid verification code');
    }

    await this.redisService.del(`otp:${dto.email}`);

    // Mark user email as verified
    await this.prisma.user.update({
      where: { email: dto.email },
      data: { emailVerified: true },
    });

    return { message: 'Email verified successfully. You can now log in.' };
  }

  async refreshToken(token: string) {
    try {
      const payload = this.jwtService.verify<{
        sub: string;
        type?: string;
        ver?: number;
      }>(token);
      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || payload.ver !== user.tokenVersion) {
        throw new UnauthorizedException();
      }
      return {
        accessToken: this.generateAccessToken(user),
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

  }

  async logout(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  async googleCallback(profile: any) {
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { googleId: profile.id },
          { email: profile.emails?.[0]?.value },
        ],
      },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: profile.emails[0].value,
          fullName: profile.displayName,
          googleId: profile.id,
          passwordHash: '',
          emailVerified: true,
          profile: {
            create: {
              avatarUrl: profile.photos?.[0]?.value,
            },
          },
        },
      });
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: profile.id, emailVerified: true },
      });
    }

    return user;
  }

  async verifyFirebasePhone(idToken: string) {
    try {
      if (!getApps().length) {
        initializeApp();
      }
      const decodedToken = await getAuth().verifyIdToken(idToken);
      const phone = decodedToken.phone_number;
      if (!phone) throw new BadRequestException('No phone number found in token');

      const user = await this.prisma.user.findUnique({ where: { firebaseUid: decodedToken.uid } });
      if (user) {
        return await this.prisma.user.update({
          where: { id: user.id },
          data: { phone },
        });
      }
    } catch (error) {
      throw new UnauthorizedException('Invalid Firebase token');
    }
  }

  generateAccessToken(user: any) {
    const userId = user.id || user.sub;
    return this.jwtService.sign(
      {
        sub: userId,
        email: user.email,
        role: user.role,
        type: 'access',
        ver: user.tokenVersion ?? 0,
      },
      { expiresIn: this.configService.get('JWT_ACCESS_TOKEN_TTL') || '15m' },
    );
  }

  generateRefreshToken(user: any, rememberMe?: boolean) {
    const userId = user.id || user.sub;
    return this.jwtService.sign(
      { sub: userId, type: 'refresh', ver: user.tokenVersion ?? 0 },
      { expiresIn: rememberMe ? (this.configService.get('JWT_REMEMBER_ME_TTL') || '30d') : '1d' },
    );
  }
}
