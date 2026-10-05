import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class DailyPlanService {
  constructor(private prisma: PrismaService) {}

  async getOrCreateTodayPlan(userId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existingPlan = await this.prisma.dailyPlan.findFirst({
      where: {
        userId,
        planDate: today,
      },
      include: {
        tasks: {
          include: {
            learningTask: {
              include: {
                learningResource: true,
                topic: true,
              },
            },
          },
        },
      },
    });

    if (existingPlan && existingPlan.status === 'PARTIAL') {
      return existingPlan;
    }

    const roadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
    });

    if (!roadmap) {
      throw new NotFoundException('No active roadmap found');
    }

    const inProgressTopics = await this.prisma.roadmapTopic.findMany({
      where: { roadmapId: roadmap.id, status: 'IN_PROGRESS' },
      orderBy: { sequenceOrder: 'asc' },
    });

    if (inProgressTopics.length === 0) {
      return { message: 'No topics in progress. Please update your roadmap.' };
    }

    let budget = roadmap.availableMinutesPerDay;
    const selectedTasks: any[] = [];

    if (existingPlan) {
      for (const t of existingPlan.tasks) {
        if (t.status === 'PENDING') {
          selectedTasks.push(t);
          budget -= (t.learningTask.estimatedMinutes || 30);
        }
      }
    }

    if (budget > 0) {
      for (const rt of inProgressTopics) {
        if (budget <= 0) break;

        const allTopicTasks = await this.prisma.learningTask.findMany({
          where: { topicId: rt.topicId },
          orderBy: { sequenceOrder: 'asc' },
          include: { learningResource: true, topic: true },
        });

        const completedPlanTasks = await this.prisma.dailyPlanTask.findMany({
          where: {
            dailyPlan: { userId },
            learningTask: { topicId: rt.topicId },
            status: 'COMPLETED'
          }
        });
        const completedIds = new Set(completedPlanTasks.map(t => t.learningTaskId));
        
        // Also check if already queued in selectedTasks
        const queuedIds = new Set(selectedTasks.map(t => t.learningTaskId));

        const pendingTasks = allTopicTasks.filter(t => !completedIds.has(t.id) && !queuedIds.has(t.id));

        for (const pt of pendingTasks) {
          if (budget < (pt.estimatedMinutes || 30)) {
            // Can't fit this task, but we'll try to add something smaller if possible,
            // or just stop here for simplicity as ordered by sequence.
            break; 
          }
          selectedTasks.push({
            learningTaskId: pt.id,
            learningTask: pt,
          });
          budget -= (pt.estimatedMinutes || 30);
        }

        if (pendingTasks.length === 0) {
          // If all done, we could add a QUIZ_CHECK pseudo-task or notify readiness
          // For now, we just proceed.
        }
      }
    }

    let planId = existingPlan?.id;
    if (!planId) {
      const plan = await this.prisma.dailyPlan.create({
        data: {
          userId,
          planDate: today,
          status: 'PENDING',
          expectedDurationMin: roadmap.availableMinutesPerDay - budget,
        }
      });
      planId = plan.id;
    }

    const scheduledTaskIds = new Set((existingPlan?.tasks ?? []).map((task) => task.learningTaskId));
    const newTasks = selectedTasks.filter((task) => !scheduledTaskIds.has(task.learningTaskId));
    if (newTasks.length > 0) {
      await this.prisma.dailyPlanTask.createMany({
        data: newTasks.map((task) => ({
          dailyPlanId: planId!,
          learningTaskId: task.learningTaskId,
          status: 'PENDING',
        })),
      });
      if (existingPlan?.status === 'COMPLETED') {
        const addedMinutes = newTasks.reduce(
          (sum, task) => sum + (task.learningTask.estimatedMinutes || 30),
          0,
        );
        await this.prisma.dailyPlan.update({
          where: { id: existingPlan.id },
          data: {
            status: 'PENDING',
            expectedDurationMin: { increment: addedMinutes },
          },
        });
      }
    }

    const finalPlan = await this.prisma.dailyPlan.findUnique({
      where: { id: planId },
      include: {
        tasks: {
          include: {
            learningTask: {
              include: { learningResource: true, topic: true }
            }
          }
        }
      }
    });

    return {
      planId: finalPlan!.id,
      planDate: finalPlan!.planDate,
      expectedDurationMin: finalPlan!.expectedDurationMin,
      tasks: finalPlan!.tasks.map(t => ({
        id: t.id,
        title: t.learningTask.title,
        type: t.learningTask.type,
        estimatedMinutes: t.learningTask.estimatedMinutes,
        status: t.status,
        resource: t.learningTask.learningResource,
      }))
    };
  }

  async completeTask(userId: string, taskId: string) {
    const task = await this.prisma.dailyPlanTask.findFirst({
      where: { id: taskId, dailyPlan: { userId } },
      include: { dailyPlan: true, learningTask: true },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.learningTask.completionType === 'QUIZ_VERIFIABLE') {
      throw new BadRequestException('Complete the quick check to finish this task');
    }

    const completion = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.dailyPlanTask.updateMany({
        where: {
          id: taskId,
          dailyPlan: { userId },
          status: 'PENDING',
        },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      if (updated.count === 0) {
        return { alreadyCompleted: true, allTopicTasksDone: false };
      }

      await tx.profile.update({
        where: { userId },
        data: { totalLearningMinutes: { increment: task.learningTask.estimatedMinutes || 30 } },
      });
      await tx.activityEvent.create({
        data: {
          userId,
          eventType: 'DAILY_PLAN_TASK_COMPLETED',
          metadata: { taskId },
        },
      });

      const [allTopicTasks, completedPlanTasks, remainingInPlan] = await Promise.all([
        tx.learningTask.count({
          where: { topicId: task.learningTask.topicId },
        }),
        tx.dailyPlanTask.count({
          where: {
            dailyPlan: { userId },
            learningTask: { topicId: task.learningTask.topicId },
            status: 'COMPLETED',
          },
        }),
        tx.dailyPlanTask.count({
          where: { dailyPlanId: task.dailyPlanId, status: 'PENDING' },
        }),
      ]);

      await tx.dailyPlan.update({
        where: { id: task.dailyPlanId },
        data: { status: remainingInPlan === 0 ? 'COMPLETED' : 'PARTIAL' },
      });

      return {
        alreadyCompleted: false,
        allTopicTasksDone: allTopicTasks > 0 && completedPlanTasks >= allTopicTasks,
      };
    });

    if (completion.alreadyCompleted) {
      return { success: true };
    }

    const streakDays = await this.updateStreak(userId);

    return {
      success: true,
      allTopicTasksDone: completion.allTopicTasksDone,
      message: completion.allTopicTasksDone ? 'Ready for mastery assessment' : undefined,
      streakDays,
    };
  }

  async updateStreak(userId: string) {
    const events = await this.prisma.activityEvent.findMany({
      where: { userId, eventType: 'DAILY_PLAN_TASK_COMPLETED' },
      orderBy: { occurredAt: 'desc' },
      take: 2,
    });

    const profile = await this.prisma.profile.findUnique({ where: { userId } });
    if (!profile) return 0;

    if (events.length === 0) return profile.streakDays;

    const lastEventTime = events[0].occurredAt.getTime();
    const now = Date.now();
    const diffDays = (now - lastEventTime) / 86400000;

    let newStreak = profile.streakDays;
    if (diffDays > 2) {
      // Gap > 1 full day
      newStreak = 1;
    } else if (diffDays > 1) {
      newStreak += 1;
    }

    if (newStreak !== profile.streakDays) {
      await this.prisma.profile.update({
        where: { userId },
        data: { streakDays: newStreak },
      });
    }

    return newStreak;
  }

  async getPlanHistory(userId: string, limit = 30) {
    return this.prisma.dailyPlan.findMany({
      where: { userId },
      orderBy: { planDate: 'desc' },
      take: limit,
      include: { tasks: true },
    });
  }
}
