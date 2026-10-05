import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

const remediationPlanInclude = {
  tasks: {
    orderBy: { sequenceOrder: 'asc' as const },
    include: {
      resource: {
        select: { title: true, url: true, provider: true, estimatedMinutes: true },
      },
    },
  },
  topic: { select: { id: true, name: true } },
};

@Injectable()
export class RemediationService {
  constructor(private readonly prisma: PrismaService) {}

  async generateRemediationPlan(userId: string, examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        topic: {
          include: {
            learningResources: {
              where: { url: { not: null }, lastVerifiedAt: { not: null } },
              orderBy: [{ qualityScore: 'desc' }, { lastVerifiedAt: 'desc' }],
            },
            learningTasks: {
              where: { type: 'PRACTICE' },
              orderBy: { sequenceOrder: 'asc' },
              include: { learningResource: true },
            },
          },
        },
      },
    });

    if (!exam) throw new NotFoundException('Exam not found');
    if (exam.userId !== userId) throw new ForbiddenException('Exam does not belong to user');
    if (exam.examType !== 'TOPIC_MASTERY' || exam.status !== 'FAILED' || !exam.topic || !exam.topicId) {
      throw new BadRequestException('Remediation is available only after a failed topic mastery assessment');
    }

    const existing = await this.prisma.remediationPlan.findUnique({
      where: { examId },
      include: remediationPlanInclude,
    });
    if (existing) return existing;

    const reviewResource = exam.topic.learningResources[0];
    const practiceTask = exam.topic.learningTasks[0];
    if (!reviewResource && !practiceTask) {
      throw new BadRequestException('No reviewed resource or practice activity is available for this topic');
    }

    const tasks = [
      ...(reviewResource
        ? [{
            type: 'REVIEW',
            title: `Review ${exam.topic.name}: ${reviewResource.title}`,
            estimatedMinutes: reviewResource.estimatedMinutes ?? 15,
            resourceId: reviewResource.id,
          }]
        : []),
      ...(practiceTask
        ? [{
            type: 'PRACTICE',
            title: `Practice: ${practiceTask.title}`,
            estimatedMinutes: practiceTask.estimatedMinutes,
            resourceId: practiceTask.learningResourceId,
          }]
        : []),
    ];

    return this.prisma.remediationPlan.upsert({
      where: { examId },
      create: {
        userId,
        examId,
        topicId: exam.topicId,
        tasks: {
          create: tasks.map((task, index) => ({
            ...task,
            sequenceOrder: index + 1,
          })),
        },
      },
      update: {},
      include: remediationPlanInclude,
    });
  }

  async getLatestPlan(userId: string, topicId: string) {
    const roadmapTopic = await this.prisma.roadmapTopic.findFirst({
      where: { topicId, roadmap: { userId, status: 'ACTIVE' } },
      select: { topicId: true },
    });
    if (!roadmapTopic) throw new NotFoundException('Topic not found in your active roadmap');

    const latestFailedExam = await this.prisma.exam.findFirst({
      where: { userId, topicId, examType: 'TOPIC_MASTERY', status: 'FAILED' },
      orderBy: { completedAt: 'desc' },
      select: { id: true },
    });
    const plan = latestFailedExam
      ? await this.prisma.remediationPlan.findUnique({
          where: { examId: latestFailedExam.id },
          include: remediationPlanInclude,
        })
      : null;

    return { failedExamId: latestFailedExam?.id ?? null, plan };
  }

  async completeTask(userId: string, taskId: string) {
    return this.prisma.$transaction(async (tx) => {
      const task = await tx.remediationTask.findFirst({
        where: { id: taskId, plan: { userId } },
        include: { plan: true },
      });
      if (!task) throw new NotFoundException('Remediation task not found');

      if (!task.completedAt && task.plan.status === 'IN_PROGRESS') {
        await tx.remediationTask.updateMany({
          where: { id: taskId, completedAt: null, plan: { status: 'IN_PROGRESS' } },
          data: { completedAt: new Date() },
        });
        const remaining = await tx.remediationTask.count({
          where: { planId: task.planId, completedAt: null },
        });
        if (remaining === 0) {
          await tx.remediationPlan.updateMany({
            where: { id: task.planId, userId, status: 'IN_PROGRESS' },
            data: { status: 'COMPLETED', completedAt: new Date() },
          });
        }
      }

      return tx.remediationPlan.findUniqueOrThrow({
        where: { id: task.planId },
        include: remediationPlanInclude,
      });
    });
  }
}
