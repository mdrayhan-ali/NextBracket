import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AchievementsService } from './achievements.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/achievements')
@UseGuards(JwtAuthGuard)
export class AchievementsController {
  constructor(private readonly achievementsService: AchievementsService) {}

  @Get()
  async getAllBadges() {
    return this.achievementsService.getAllBadges();
  }

  @Get('my')
  async getMyBadges(@CurrentUser('id') userId: string) {
    return this.achievementsService.getUserBadges(userId);
  }

  @Post('evaluate')
  async evaluateMyBadges(@CurrentUser('id') userId: string) {
    return this.achievementsService.evaluateBadges(userId);
  }
}
