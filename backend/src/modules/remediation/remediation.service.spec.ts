import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RemediationService } from './remediation.service.js';

describe('RemediationService', () => {
  const transaction = {
    remediationTask: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    remediationPlan: {
      updateMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
  };
  const prisma = {
    exam: { findUnique: vi.fn(), findFirst: vi.fn() },
    remediationPlan: { findUnique: vi.fn(), upsert: vi.fn() },
    roadmapTopic: { findFirst: vi.fn() },
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const service = new RemediationService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('persists an idempotent plan using only reviewed resources and topic practice', async () => {
    prisma.exam.findUnique.mockResolvedValue({
      id: 'failed-exam',
      userId: 'user',
      examType: 'TOPIC_MASTERY',
      status: 'FAILED',
      topicId: 'topic',
      topic: {
        name: 'API Fundamentals',
        learningResources: [{
          id: 'resource',
          title: 'Reviewed API Guide',
          estimatedMinutes: 12,
        }],
        learningTasks: [{
          title: 'Build a small API',
          estimatedMinutes: 20,
          learningResourceId: null,
        }],
      },
    });
    prisma.remediationPlan.findUnique.mockResolvedValue(null);
    prisma.remediationPlan.upsert.mockResolvedValue({ id: 'plan', status: 'IN_PROGRESS' });

    await expect(service.generateRemediationPlan('user', 'failed-exam')).resolves.toEqual({
      id: 'plan',
      status: 'IN_PROGRESS',
    });
    expect(prisma.remediationPlan.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { examId: 'failed-exam' },
      create: expect.objectContaining({
        tasks: {
          create: [
            expect.objectContaining({ type: 'REVIEW', resourceId: 'resource' }),
            expect.objectContaining({ type: 'PRACTICE', title: 'Practice: Build a small API' }),
          ],
        },
      }),
    }));
  });

  it('requires every remediation task to be complete before marking the plan complete', async () => {
    transaction.remediationTask.findFirst.mockResolvedValue({
      id: 'task',
      planId: 'plan',
      completedAt: null,
      plan: { status: 'IN_PROGRESS' },
    });
    transaction.remediationTask.updateMany.mockResolvedValue({ count: 1 });
    transaction.remediationTask.count.mockResolvedValue(0);
    transaction.remediationPlan.updateMany.mockResolvedValue({ count: 1 });
    transaction.remediationPlan.findUniqueOrThrow.mockResolvedValue({
      id: 'plan',
      status: 'COMPLETED',
    });

    await expect(service.completeTask('user', 'task')).resolves.toMatchObject({
      id: 'plan',
      status: 'COMPLETED',
    });
    expect(transaction.remediationPlan.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'plan', userId: 'user', status: 'IN_PROGRESS' },
      data: { status: 'COMPLETED', completedAt: expect.any(Date) },
    }));
  });
});
