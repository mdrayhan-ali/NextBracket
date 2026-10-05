import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateNoteDto } from './dto/note.dto.js';

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async getTopicResources(userId: string, topicId: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { id: topicId },
      include: {
        learningTasks: {
          include: {
            learningResource: true,
          },
          orderBy: { sequenceOrder: 'asc' }
        },
        learningResources: {
          where: {
            url: { not: null },
            lastVerifiedAt: { not: null },
          },
          orderBy: [{ qualityScore: 'desc' }, { lastVerifiedAt: 'desc' }],
        },
      },
    });

    if (!topic) {
      throw new NotFoundException('Topic not found');
    }

    const roadmapTopic = await this.prisma.roadmapTopic.findFirst({
      where: { topicId, roadmap: { userId, status: 'ACTIVE' } },
    });
    if (!roadmapTopic) {
      throw new NotFoundException('Topic is not in your active roadmap');
    }

    const planTasks = await this.prisma.dailyPlanTask.findMany({
      where: { dailyPlan: { userId }, learningTask: { topicId } },
      orderBy: { completedAt: 'desc' },
    });
    const completedTaskIds = new Set(
      planTasks.filter((task) => task.status === 'COMPLETED').map((task) => task.learningTaskId),
    );
    const pendingTaskByLearningTaskId = new Map(
      planTasks.filter((task) => task.status === 'PENDING').map((task) => [task.learningTaskId, task.id]),
    );
    const totalTasks = topic.learningTasks.length;
    const completedTasks = topic.learningTasks.filter((task) => completedTaskIds.has(task.id)).length;

    return {
      ...topic,
      roadmapStatus: roadmapTopic.status,
      progressPct: totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0,
      masteryReady: totalTasks > 0 && completedTasks === totalTasks,
      learningTasks: topic.learningTasks.map((task) => ({
        ...task,
        completed: completedTaskIds.has(task.id),
        dailyPlanTaskId: pendingTaskByLearningTaskId.get(task.id) ?? null,
      })),
    };
  }

  async createNote(userId: string, topicId: string, dto: CreateNoteDto) {
    const topic = await this.prisma.topic.findUnique({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Topic not found');
    }

    return this.prisma.note.create({
      data: {
        userId,
        topicId,
        body: dto.body,
      },
    });
  }

  async getNotes(userId: string, topicId: string) {
    return this.prisma.note.findMany({
      where: {
        userId,
        topicId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
