import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { RoadmapService } from './roadmap.service.js';
import { GenerateRoadmapDto } from './dto/generate-roadmap.dto.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/roadmap')
export class RoadmapController {
  constructor(private readonly roadmapService: RoadmapService) {}

  @Post('generate')
  async generateRoadmap(@CurrentUser() user: any, @Body() dto: GenerateRoadmapDto) {
    return this.roadmapService.generateRoadmap(user.id, dto);
  }

  @Get('current')
  async getCurrentRoadmap(@CurrentUser() user: any) {
    return this.roadmapService.getCurrentRoadmap(user.id);
  }

  @Get('topics/:topicId/status')
  async getTopicStatus(@CurrentUser() user: any, @Param('topicId') topicId: string) {
    return this.roadmapService.getTopicStatus(user.id, topicId);
  }

  @Post('replan')
  async replanRoadmap(@CurrentUser() user: any) {
    return this.roadmapService.replanRoadmap(user.id);
  }
}
