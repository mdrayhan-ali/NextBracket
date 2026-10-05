import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RoadmapService } from './roadmap.service.js';

describe('RoadmapService.replanRoadmap', () => {
  const prisma = {
    roadmap: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    activityEvent: { create: vi.fn() },
  };
  const service = new RoadmapService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.roadmap.findFirst.mockResolvedValue({
      id: 'roadmap',
      availableMinutesPerDay: 60,
      learningDaysPerWeek: 5,
      topics: [
        {
          status: 'IN_PROGRESS',
          remainingHours: 10,
          topic: { estimatedHours: 40 },
        },
        {
          status: 'MASTERED',
          remainingHours: 5,
          topic: { estimatedHours: 30 },
        },
      ],
    });
    prisma.roadmap.update.mockImplementation(async ({ data }) => data);
  });

  it('replans using personalized remaining topic effort, excluding mastered topics', async () => {
    const before = Date.now();
    const result = await service.replanRoadmap('user');
    const after = Date.now();
    const completionDate = result.roadmap.estimatedCompletionDate as Date;
    const expectedDays = Math.ceil((10 * 1.15 / 5) * 7);

    expect(completionDate.getTime()).toBeGreaterThanOrEqual(before + expectedDays * 86400000);
    expect(completionDate.getTime()).toBeLessThanOrEqual(after + expectedDays * 86400000);
    expect(prisma.roadmap.update).toHaveBeenCalledWith({
      where: { id: 'roadmap' },
      data: { estimatedCompletionDate: expect.any(Date) },
    });
  });
});
