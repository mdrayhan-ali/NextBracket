import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DailyPlanService } from './daily-plan.service.js';

describe('DailyPlanService.completeTask', () => {
  const tx = {
    dailyPlanTask: {
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    learningTask: { count: vi.fn() },
    profile: { update: vi.fn() },
    activityEvent: { create: vi.fn() },
    dailyPlan: { update: vi.fn() },
  };
  const prisma = {
    dailyPlanTask: { findFirst: vi.fn() },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = new DailyPlanService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.dailyPlanTask.findFirst.mockResolvedValue({
      id: 'plan-task',
      status: 'PENDING',
      dailyPlanId: 'plan',
      learningTask: { topicId: 'topic', estimatedMinutes: 25 },
    });

    tx.dailyPlanTask.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    tx.learningTask.count.mockResolvedValue(1);
    tx.dailyPlanTask.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(0);
    vi.spyOn(service, 'updateStreak').mockResolvedValue(1);
  });

  it('records learning time and completion activity only once across retries', async () => {
    await expect(service.completeTask('user', 'plan-task')).resolves.toMatchObject({
      success: true,
      allTopicTasksDone: true,
    });
    await expect(service.completeTask('user', 'plan-task')).resolves.toEqual({
      success: true,
    });

    expect(tx.profile.update).toHaveBeenCalledTimes(1);
    expect(tx.activityEvent.create).toHaveBeenCalledTimes(1);
    expect(tx.dailyPlan.update).toHaveBeenCalledTimes(1);
    expect(service.updateStreak).toHaveBeenCalledTimes(1);
  });
});

describe('DailyPlanService daily-plan reactivation', () => {
  it('adds newly unlocked topic tasks to a completed plan for the same day', async () => {
    const dailyPlan = {
      findFirst: vi.fn().mockResolvedValue({
        id: 'today',
        status: 'COMPLETED',
        tasks: [{
          learningTaskId: 'old-task',
          status: 'COMPLETED',
          learningTask: { estimatedMinutes: 30 },
        }],
      }),
      update: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({
        id: 'today',
        tasks: [{
          id: 'new-plan-task',
          learningTaskId: 'new-task',
          status: 'PENDING',
          learningTask: {
            title: 'Newly unlocked lesson',
            type: 'LESSON',
            estimatedMinutes: 30,
            learningResource: null,
          },
        }],
      }),
    };
    const roadmapTopic = {
      findMany: vi.fn().mockResolvedValue([{ topicId: 'unlocked-topic' }]),
    };
    const learningTask = {
      findMany: vi.fn().mockResolvedValue([{
        id: 'new-task',
        title: 'Newly unlocked lesson',
        type: 'LESSON',
        estimatedMinutes: 30,
        learningResource: null,
        topic: { id: 'unlocked-topic' },
      }]),
    };
    const dailyPlanTask = {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const prisma = {
      dailyPlan,
      roadmap: { findFirst: vi.fn().mockResolvedValue({
        id: 'roadmap',
        availableMinutesPerDay: 60,
      }) },
      roadmapTopic,
      learningTask,
      dailyPlanTask,
    };
    const service = new DailyPlanService(prisma as unknown as PrismaService);

    await expect(service.getOrCreateTodayPlan('user')).resolves.toMatchObject({
      planId: 'today',
    });
    expect(dailyPlanTask.createMany).toHaveBeenCalledWith({
      data: [{ dailyPlanId: 'today', learningTaskId: 'new-task', status: 'PENDING' }],
    });
    expect(dailyPlan.update).toHaveBeenCalledWith({
      where: { id: 'today' },
      data: { status: 'PENDING', expectedDurationMin: { increment: 30 } },
    });
  });
});
