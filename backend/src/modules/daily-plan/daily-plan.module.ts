import { Module } from '@nestjs/common';
import { DailyPlanController } from './daily-plan.controller.js';
import { DailyPlanService } from './daily-plan.service.js';

@Module({
  controllers: [DailyPlanController],
  providers: [DailyPlanService],
  exports: [DailyPlanService],
})
export class DailyPlanModule {}
