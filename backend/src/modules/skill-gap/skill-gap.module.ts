import { Module } from '@nestjs/common';
import { SkillGapService } from './skill-gap.service.js';
import { SkillGapController } from './skill-gap.controller.js';

@Module({
  controllers: [SkillGapController],
  providers: [SkillGapService],
  exports: [SkillGapService],
})
export class SkillGapModule {}
