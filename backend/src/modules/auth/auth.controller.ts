import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { OtpRequestDto } from './dto/otp-request.dto.js';
import { OtpVerifyDto } from './dto/otp-verify.dto.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import {
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  clearAuthCookies,
  readCookie,
  setAuthCookies,
  setAccessCookie,
  setCsrfCookie,
} from '../../common/auth/session-cookies.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(
      dto,
      request.ip || request.socket.remoteAddress || 'unknown',
    );
    setAuthCookies(response, result.accessToken, result.refreshToken);
    const { accessToken: _accessToken, refreshToken: _refreshToken, ...safeResult } = result;
    return safeResult;
  }

  @Public()
  @Post('otp/request')
  requestOtp(@Body() dto: OtpRequestDto) {
    return this.authService.requestOtp(dto);
  }

  @Public()
  @Post('otp/verify')
  verifyOtp(@Body() dto: OtpVerifyDto) {
    return this.authService.verifyOtp(dto);
  }

  @Public()
  @Get('csrf')
  csrf(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readCookie(request, CSRF_TOKEN_COOKIE) ?? randomBytes(32).toString('base64url');
    setCsrfCookie(response, token);
    return { csrfToken: token };
  }

  @Get('session')
  session(
    @CurrentUser()
    user: { id: string; email: string; fullName: string | null },
  ) {
    return { id: user.id, email: user.email, fullName: user.fullName };
  }

  @Public()
  @Post('refresh')
  async refreshToken(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = readCookie(request, REFRESH_TOKEN_COOKIE);
    if (!refreshToken) {
      throw new UnauthorizedException('Session expired');
    }
    const result = await this.authService.refreshToken(refreshToken);
    setAccessCookie(response, result.accessToken);
    return { message: 'Session refreshed' };
  }

  @Post('logout')
  async logout(
    @CurrentUser() user: { id: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(user.id);
    clearAuthCookies(response);
    return { message: 'Logged out successfully' };
  }

  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  googleAuth() {}

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleAuthRedirect(@Req() req: Request, @Res() res: Response) {
    const rawUser = req.user as { user?: { id: string }; id?: string } | undefined;
    const user = rawUser?.user ?? rawUser;
    if (!user?.id) {
      throw new UnauthorizedException('Google authentication did not return a user');
    }
    const accessToken = this.authService.generateAccessToken(user);
    const refreshToken = this.authService.generateRefreshToken(user);
    const hasRoadmap = await this.authService.hasActiveRoadmap(user.id);
    const targetPage = hasRoadmap ? 'dashboard.html' : 'goal.html';
    const originStr = process.env.FRONTEND_ORIGIN || 'http://localhost:8080';
    const firstOrigin = originStr.split(',')[0].trim();
    const frontendUrl = firstOrigin.replace(/\/+$/, '');
    setAuthCookies(res, accessToken, refreshToken);
    const redirectUrl = `${frontendUrl}/${targetPage}`;
    return res.redirect(redirectUrl);
  }
}
