import { Controller, Get, Patch, Param } from '@nestjs/common';
import { DailyPlanService } from './daily-plan.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/daily-plan')
export class DailyPlanController {
  constructor(private readonly dailyPlanService: DailyPlanService) {}

  @Get('today')
  async getTodayPlan(@CurrentUser() user: any) {
    return this.dailyPlanService.getOrCreateTodayPlan(user.id);
  }

  @Patch('tasks/:taskId/complete')
  async completeTask(@CurrentUser() user: any, @Param('taskId') taskId: string) {
    return this.dailyPlanService.completeTask(user.id, taskId);
  }

  @Get('history')
  async getHistory(@CurrentUser() user: any) {
    return this.dailyPlanService.getPlanHistory(user.id);
  }
}
