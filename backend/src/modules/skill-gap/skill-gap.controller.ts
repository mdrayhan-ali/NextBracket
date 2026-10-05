import { Controller, Get, Param, Query } from '@nestjs/common';
import { SkillGapService } from './skill-gap.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/skill-gap')
export class SkillGapController {
  constructor(private readonly skillGapService: SkillGapService) {}

  @Get(':roleId')
  async getSkillGap(
    @CurrentUser() user: any,
    @Param('roleId') roleId: string,
    @Query('examId') examId?: string
  ) {
    return this.skillGapService.calculateSkillGap(user.id, roleId, examId);
  }

  @Get(':roleId/effort')
  async getEffort(
    @CurrentUser() user: any,
    @Param('roleId') roleId: string,
    @Query('examId') examId?: string
  ) {
    return this.skillGapService.estimateEffort(user.id, roleId, examId);
  }
}
