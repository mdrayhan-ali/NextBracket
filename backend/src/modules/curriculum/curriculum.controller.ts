import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurriculumService } from './curriculum.service.js';
import { Public } from '../../common/decorators/public.decorator.js';

@Controller('v1/curriculum')
export class CurriculumController {
  constructor(private readonly curriculumService: CurriculumService) {}

  @Public()
  @Get('roles/:roleId/topics')
  async getTopicsByRole(@Param('roleId') roleId: string) {
    return this.curriculumService.getTopicsByRole(roleId);
  }

  @Get('topics/:topicId')
  async getTopicDetail(@Param('topicId') topicId: string) {
    return this.curriculumService.getTopicDetail(topicId);
  }

  @Public()
  @Get('domains')
  async getSkillDomains() {
    return this.curriculumService.getSkillDomains();
  }
}
