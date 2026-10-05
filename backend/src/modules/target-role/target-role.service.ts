import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class TargetRoleService {
  constructor(private prisma: PrismaService) {}

  async listRoles() {
    const roles = await this.prisma.targetRole.findMany({
      include: {
        roleTopicMaps: {
          where: { importance: 'CORE' },
          include: {
            topic: {
              include: {
                learningTasks: {
                  where: { type: 'LEARN' },
                  select: { id: true },
                },
                learningResources: {
                  where: { url: { not: null } },
                  select: { id: true },
                },
              },
            },
          },
        },
        projects: { select: { id: true } },
      },
    });

    return roles
      .filter((role) => {
        const hasProject = role.projects.length > 0;
        const hasCompleteCoreCurriculum = role.roleTopicMaps.length > 0 && role.roleTopicMaps.every(
          (map) => map.topic.learningTasks.length > 0 && map.topic.learningResources.length > 0,
        );
        return hasProject && hasCompleteCoreCurriculum;
      })
      .map((role) => {
        const topicCount = role.roleTopicMaps.length;
        const estimatedTotalHours = role.roleTopicMaps
          .reduce((sum, map) => sum + (map.topic.estimatedHours || 0), 0);

        return {
          id: role.id,
          name: role.name,
          slug: role.slug,
          description: role.description,
          icon: role.icon,
          topicCount,
          estimatedTotalHours,
        };
      });
  }

  async getRoleBySlug(slug: string) {
    return this.getRole({ slug });
  }

  async getRoleById(id: string) {
    return this.getRole({ id });
  }

  async selectRole(userId: string, targetRoleId: string) {
    const role = await this.prisma.targetRole.findUnique({
      where: { id: targetRoleId },
      include: {
        roleTopicMaps: {
          where: { importance: 'CORE' },
          include: {
            topic: {
              include: {
                learningTasks: {
                  where: { type: 'LEARN' },
                  select: { id: true },
                },
                learningResources: {
                  where: { url: { not: null } },
                  select: { id: true },
                },
              },
            },
          },
        },
        projects: { select: { id: true } },
      },
    });
    if (!role) throw new BadRequestException('Selected goal does not exist');
    if (role.roleTopicMaps.length === 0) {
      throw new BadRequestException('This goal does not have a complete core curriculum yet');
    }

    await this.prisma.$transaction([
      this.prisma.profile.upsert({
        where: { userId },
        update: { currentTargetRoleId: targetRoleId },
        create: { userId, currentTargetRoleId: targetRoleId },
      }),
      this.prisma.goalEnrollment.upsert({
        where: { userId_targetRoleId: { userId, targetRoleId } },
        update: {},
        create: { userId, targetRoleId },
      }),
    ]);

    return { goalId: role.id, slug: role.slug, name: role.name };
  }

  private async getRole(where: { id: string } | { slug: string }) {
    const role = await this.prisma.targetRole.findUnique({
      where,
      include: {
        roleTopicMaps: {
          where: { importance: 'CORE' },
          include: {
            topic: {
              include: {
                domain: true,
                dependencies: true,
                learningTasks: {
                  where: { type: 'LEARN' },
                  select: { id: true },
                },
                learningResources: {
                  where: { url: { not: null } },
                  select: { id: true },
                },
              },
            },
          },
        },
        projects: {
          select: {
            id: true,
            title: true,
            description: true,
            estimatedHours: true,
            submissionType: true,
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Goal not found');
    }
    if (role.roleTopicMaps.length === 0) {
      throw new NotFoundException('Goal curriculum is not available yet');
    }

    const topicsByDomain: Record<string, any[]> = {};

    for (const map of role.roleTopicMaps) {
      const topic = map.topic;
      const domainName = topic.domain?.name || 'Uncategorized';

      if (!topicsByDomain[domainName]) {
        topicsByDomain[domainName] = [];
      }

      topicsByDomain[domainName].push({
        id: topic.id,
        name: topic.name,
        slug: topic.slug,
        estimatedHours: topic.estimatedHours,
        masteryThresholdPct: topic.masteryThresholdPct,
        importance: map.importance,
        priorityOrder: map.priorityOrder,
        dependencies: topic.dependencies.map((d) => d.prerequisiteTopicId),
      });
    }

    return {
      id: role.id,
      name: role.name,
      slug: role.slug,
      description: role.description,
      icon: role.icon,
      estimatedTotalHours: role.roleTopicMaps.reduce(
        (sum, map) => sum + (map.topic.estimatedHours || 0),
        0,
      ),
      domains: Object.keys(topicsByDomain).map((domain) => ({
        domain,
        topics: topicsByDomain[domain].sort((a, b) => a.priorityOrder - b.priorityOrder),
      })),
      projects: role.projects,
    };
  }
}
