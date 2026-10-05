import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { LearningService } from './learning.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { CreateNoteDto } from './dto/note.dto.js';

@Controller('v1/learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('topic/:topicId')
  async getTopicResources(@CurrentUser() user: any, @Param('topicId') topicId: string) {
    return this.learningService.getTopicResources(user.id, topicId);
  }

  @Post('topic/:topicId/notes')
  async createNote(
    @CurrentUser() user: any,
    @Param('topicId') topicId: string,
    @Body() dto: CreateNoteDto
  ) {
    return this.learningService.createNote(user.id, topicId, dto);
  }

  @Get('topic/:topicId/notes')
  async getNotes(
    @CurrentUser() user: any,
    @Param('topicId') topicId: string
  ) {
    return this.learningService.getNotes(user.id, topicId);
  }
}
