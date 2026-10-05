import { Module } from '@nestjs/common';
import { AiUsageController } from './ai-usage.controller.js';
import { AiUsageService } from './ai-usage.service.js';

/**
 * Cross-cutting AI cost/quota logging, used internally by Assessment.
 */
@Module({
  controllers: [AiUsageController],
  providers: [AiUsageService],
  exports: [AiUsageService],
})
export class AiUsageModule {}
