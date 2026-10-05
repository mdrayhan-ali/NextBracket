import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TargetRoleService } from './target-role.service.js';

describe('TargetRoleService', () => {
  const prisma = {
    targetRole: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    profile: {
      upsert: vi.fn(),
    },
    goalEnrollment: {
      upsert: vi.fn(),
    },
    $transaction: vi.fn(async (operations: Promise<unknown>[]) => Promise.all(operations)),
  };
  const service = new TargetRoleService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists only goals with complete core topics and a project', async () => {
    prisma.targetRole.findMany.mockResolvedValue([
      {
        id: 'supported',
        name: 'Backend Developer',
        slug: 'backend-dev',
        description: 'Build backend systems',
        icon: null,
        roleTopicMaps: [{
          importance: 'CORE',
          topic: {
            estimatedHours: 10,
            learningTasks: [{ id: 'learn-task' }],
            learningResources: [{ id: 'resource' }],
          },
        }],
        projects: [{ id: 'project' }],
      },
      {
        id: 'incomplete',
        name: 'Frontend Developer',
        slug: 'frontend-dev',
        description: 'Build user interfaces',
        icon: null,
        roleTopicMaps: [],
        projects: [],
      },
    ]);

    await expect(service.listRoles()).resolves.toEqual([
      expect.objectContaining({
        id: 'supported',
        topicCount: 1,
        estimatedTotalHours: 10,
      }),
    ]);
  });

  it('rejects selecting a goal without core curriculum', async () => {
    prisma.targetRole.findUnique.mockResolvedValue({
      id: 'incomplete',
      name: 'Frontend Developer',
      slug: 'frontend-dev',
      roleTopicMaps: [],
      projects: [],
    });

    await expect(service.selectRole('user-id', 'incomplete')).rejects.toThrow(
      'This goal does not have a complete core curriculum yet',
    );
    expect(prisma.profile.upsert).not.toHaveBeenCalled();
  });

  it('persists a supported selection as a goal enrollment with the profile', async () => {
    prisma.targetRole.findUnique.mockResolvedValue({
      id: 'supported',
      name: 'Backend Developer',
      slug: 'backend-dev',
      roleTopicMaps: [{
        topic: {
          learningTasks: [{ id: 'learn-task' }],
          learningResources: [{ id: 'resource' }],
        },
      }],
      projects: [{ id: 'project' }],
    });

    await expect(service.selectRole('user-id', 'supported')).resolves.toEqual({
      goalId: 'supported',
      slug: 'backend-dev',
      name: 'Backend Developer',
    });
    expect(prisma.profile.upsert).toHaveBeenCalledOnce();
    expect(prisma.goalEnrollment.upsert).toHaveBeenCalledOnce();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });
});
