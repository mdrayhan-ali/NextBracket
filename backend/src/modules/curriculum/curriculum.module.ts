import { Module } from '@nestjs/common';
import { CurriculumController } from './curriculum.controller.js';
import { CurriculumService } from './curriculum.service.js';

/**
 * Domain/Topic/TopicDependency/RoleTopicMap/LearningTask/LearningResource — the curated curriculum graph. Read-mostly; LLM never writes here directly.
 */
@Module({
  controllers: [CurriculumController],
  providers: [CurriculumService],
  exports: [CurriculumService],
})
export class CurriculumModule {}
