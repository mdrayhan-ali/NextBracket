import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AchievementsService } from './achievements.service.js';

describe('AchievementsService', () => {
  const tx = {
    userBadge: { createMany: vi.fn() },
    activityEvent: { create: vi.fn() },
  };
  const prisma = {
    user: { findUnique: vi.fn() },
    badge: { findMany: vi.fn() },
    userBadge: { findMany: vi.fn() },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = new AchievementsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({
      exams: [{ examType: 'DIAGNOSTIC', status: 'COMPLETED' }],
      profile: { streakDays: 7 },
      goalEnrollments: [{
        status: 'MASTERED',
        targetRole: { slug: 'backend-dev' },
      }],
      roadmaps: [],
      projectSubmissions: [],
      activityEvents: [],
    });
    prisma.badge.findMany.mockResolvedValue([
      { id: 'first-steps', criteriaType: 'DIAGNOSTIC_COMPLETED' },
      { id: 'streak', criteriaType: 'STREAK_7' },
      { id: 'backend-builder', criteriaType: 'GOAL_MASTERY_BACKEND_DEV' },
      { id: 'unmet', criteriaType: 'PROJECT_APPROVED' },
    ]);
    prisma.userBadge.findMany.mockResolvedValue([]);
    tx.userBadge.createMany.mockResolvedValue({ count: 1 });
  });

  it('awards only satisfied server-derived criteria and records each issuance', async () => {
    await expect(service.evaluateBadges('user')).resolves.toEqual({ awarded: 3 });

    expect(tx.userBadge.createMany).toHaveBeenCalledTimes(3);
    expect(tx.activityEvent.create).toHaveBeenCalledTimes(3);
    expect(tx.userBadge.createMany).toHaveBeenCalledWith({
      data: [{ userId: 'user', badgeId: 'backend-builder' }],
      skipDuplicates: true,
    });
  });
});
