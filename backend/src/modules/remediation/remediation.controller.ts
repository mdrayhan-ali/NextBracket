import { Controller, Get, Post, Param } from '@nestjs/common';
import { RemediationService } from './remediation.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/remediation')
export class RemediationController {
  constructor(private readonly remediationService: RemediationService) {}

  @Post('plan/:examId')
  async generateRemediationPlan(
    @CurrentUser() user: any,
    @Param('examId') examId: string
  ) {
    return this.remediationService.generateRemediationPlan(user.id, examId);
  }

  @Get('topic/:topicId/latest')
  async getLatestPlan(
    @CurrentUser() user: any,
    @Param('topicId') topicId: string
  ) {
    return this.remediationService.getLatestPlan(user.id, topicId);
  }

  @Post('task/:taskId/complete')
  async completeTask(
    @CurrentUser() user: any,
    @Param('taskId') taskId: string
  ) {
    return this.remediationService.completeTask(user.id, taskId);
  }
}
