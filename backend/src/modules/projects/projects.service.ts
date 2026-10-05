import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async listProjects(userId: string, roleId?: string, topicId?: string) {
    return this.prisma.project.findMany({
      where: {
        ...(roleId ? { targetRoleId: roleId } : {}),
        ...(topicId ? { topicId } : {}),
      },
      include: {
        topic: { select: { id: true, name: true, slug: true } },
        targetRole: { select: { id: true, name: true, slug: true } },
        submissions: {
          where: { userId },
          orderBy: { submittedAt: 'desc' },
          take: 1,
        },
      },
    }).then((projects) => projects.map(({ submissions, ...project }) => ({
      ...project,
      submission: submissions[0] ?? null,
    })));
  }

  async getProject(userId: string, projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        topic: { select: { id: true, name: true } },
        targetRole: { select: { id: true, name: true } },
        submissions: {
          where: { userId },
          orderBy: { submittedAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async submitProject(userId: string, projectId: string, body: { repoUrl?: string; demoUrl?: string; notes?: string }) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');

    const submissionText = JSON.stringify({
      repoUrl: body.repoUrl || '',
      demoUrl: body.demoUrl || '',
      notes: body.notes || '',
    });

    return this.prisma.projectSubmission.create({
      data: {
        userId,
        projectId,
        submissionUrlOrText: submissionText,
      },
    });
  }

  async evaluateSubmission(submissionId: string, status: 'APPROVED' | 'NEEDS_REVISION', feedback?: string) {
    const submission = await this.prisma.projectSubmission.findUnique({ where: { id: submissionId } });
    if (!submission) throw new NotFoundException('Submission not found');

    return this.prisma.projectSubmission.update({
      where: { id: submissionId },
      data: {
        status: status as any,
        feedback: feedback || null,
        reviewedAt: new Date(),
      },
    });
  }

  async getUserSubmissions(userId: string) {
    return this.prisma.projectSubmission.findMany({
      where: { userId },
      include: {
        project: { select: { id: true, title: true, description: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }
}
