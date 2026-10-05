import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService, ConfigModule } from '@nestjs/config';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { GoogleStrategy } from './strategies/google.strategy.js';
import { RedisModule } from '../../common/redis/redis.module.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { requireJwtSecret } from '../../common/auth/jwt-secret.js';

@Module({
  imports: [
    PassportModule,
    RedisModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const secret = requireJwtSecret(configService.get<string>('JWT_SECRET'));
        return {
          secret,
          signOptions: {
            expiresIn: (configService.get<string>('JWT_ACCESS_TOKEN_TTL') || '15m') as any,
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    GoogleAuthGuard,
    {
      provide: GoogleStrategy,
      useFactory: (configService: ConfigService, authService: AuthService) => {
        if (
          !configService.get<string>('GOOGLE_CLIENT_ID') ||
          !configService.get<string>('GOOGLE_CLIENT_SECRET') ||
          !configService.get<string>('GOOGLE_CALLBACK_URL')
        ) {
          return null;
        }
        return new GoogleStrategy(configService, authService);
      },
      inject: [ConfigService, AuthService],
    },
  ],
  exports: [AuthService],
})
export class AuthModule {}
