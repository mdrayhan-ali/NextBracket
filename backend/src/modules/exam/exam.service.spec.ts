import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ExamService } from './exam.service.js';

describe('ExamService mastery retry gate', () => {
  it('blocks retries until the remediation plan for the latest failed attempt is complete', async () => {
    const prisma = {
      roadmapTopic: {
        findFirst: vi.fn().mockResolvedValue({
          topicId: 'topic',
          status: 'IN_PROGRESS',
          topic: { masteryThresholdPct: 90 },
          roadmap: { targetRoleId: 'role' },
        }),
      },
      learningTask: { count: vi.fn().mockResolvedValue(1) },
      dailyPlanTask: { count: vi.fn().mockResolvedValue(1) },
      exam: { findFirst: vi.fn().mockResolvedValue({ id: 'failed-exam' }) },
      remediationPlan: { findUnique: vi.fn().mockResolvedValue({ status: 'IN_PROGRESS' }) },
    };
    const service = new ExamService(prisma as unknown as PrismaService);

    await expect(service.startMastery('user', { topicId: 'topic' }))
      .rejects.toThrow('Complete the targeted remediation plan before retrying mastery');
    expect(prisma.remediationPlan.findUnique).toHaveBeenCalledWith({
      where: { examId: 'failed-exam' },
      select: { status: true },
    });
  });
});

describe('ExamService quick checks', () => {
  const tx = {
    exam: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      findFirstOrThrow: vi.fn(),
    },
    activityEvent: { create: vi.fn() },
    goalEnrollment: { updateMany: vi.fn() },
    learningTask: { findFirst: vi.fn() },
    dailyPlanTask: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    profile: { update: vi.fn() },
    dailyPlan: { update: vi.fn() },
    roadmapTopic: { update: vi.fn() },
    topicDependency: { findMany: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = new ExamService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
    tx.exam.findFirst.mockResolvedValue({
      id: 'quick-check',
      examType: 'QUICK_CHECK',
      status: 'IN_PROGRESS',
      topicId: 'topic',
      targetRoleId: 'role',
      questions: [
        { answer: { isCorrect: true }, topic: { name: 'API' } },
        { answer: { isCorrect: true }, topic: { name: 'API' } },
        { answer: { isCorrect: true }, topic: { name: 'API' } },
        { answer: { isCorrect: true }, topic: { name: 'API' } },
        { answer: { isCorrect: false }, topic: { name: 'API' } },
      ],
    });
    tx.exam.updateMany.mockResolvedValue({ count: 1 });
    tx.exam.findFirstOrThrow.mockResolvedValue({
      id: 'quick-check',
      examType: 'QUICK_CHECK',
      status: 'COMPLETED',
      overallScore: 80,
      level: null,
      resultBreakdown: { correct: 4, total: 5 },
      completedAt: new Date(),
    });
    tx.learningTask.findFirst.mockResolvedValue(null);
  });

  it('records the result without passing or unlocking a mastery topic', async () => {
    const result = await service.completeExam('user', 'quick-check');

    expect(result).toMatchObject({
      examType: 'QUICK_CHECK',
      status: 'COMPLETED',
      overallScore: 80,
      level: null,
      resultBreakdown: { correct: 4, total: 5 },
    });
    expect(tx.activityEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eventType: 'QUICK_CHECK_COMPLETED' }),
    }));
    expect(tx.roadmapTopic.update).not.toHaveBeenCalled();
    expect(tx.topicDependency.findMany).not.toHaveBeenCalled();
  });

  it('completes a scheduled quick-check task only through its quiz attempt', async () => {
    tx.learningTask.findFirst.mockResolvedValue({
      id: 'quiz-task',
      estimatedMinutes: 10,
    });
    tx.dailyPlanTask.findMany.mockResolvedValue([
      { id: 'scheduled-task', dailyPlanId: 'daily-plan' },
    ]);
    tx.dailyPlanTask.updateMany.mockResolvedValue({ count: 1 });
    tx.dailyPlanTask.count.mockResolvedValue(0);

    await service.completeExam('user', 'quick-check');

    expect(tx.dailyPlanTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ['scheduled-task'] } }),
      data: expect.objectContaining({ status: 'COMPLETED', score: 80 }),
    }));
    expect(tx.profile.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { totalLearningMinutes: { increment: 10 } },
    }));
    expect(tx.dailyPlan.update).toHaveBeenCalledWith({
      where: { id: 'daily-plan' },
      data: { status: 'COMPLETED' },
    });
  });
});
