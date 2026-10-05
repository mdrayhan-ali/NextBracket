import { Controller, Get, Post, Patch, Body, Param, Query } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';

@Controller('v1/projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  listProjects(
    @CurrentUser() user: any,
    @Query('roleId') roleId?: string,
    @Query('topicId') topicId?: string,
  ) {
    return this.projectsService.listProjects(user.id, roleId, topicId);
  }

  @Get('submissions/my')
  mySubmissions(@CurrentUser() user: any) {
    return this.projectsService.getUserSubmissions(user.id);
  }

  @Get(':id')
  getProject(@CurrentUser() user: any, @Param('id') id: string) {
    return this.projectsService.getProject(user.id, id);
  }

  @Post(':id/submit')
  submitProject(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: { repoUrl?: string; demoUrl?: string; notes?: string },
  ) {
    return this.projectsService.submitProject(user.id, id, body);
  }

  @Patch('submissions/:submissionId/evaluate')
  @Roles('ADMIN')
  evaluateSubmission(
    @Param('submissionId') submissionId: string,
    @Body() body: { status: 'APPROVED' | 'NEEDS_REVISION'; feedback?: string },
  ) {
    return this.projectsService.evaluateSubmission(submissionId, body.status, body.feedback);
  }
}
