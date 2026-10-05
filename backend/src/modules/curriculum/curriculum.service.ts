import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class CurriculumService {
  constructor(private prisma: PrismaService) {}

  async getTopicsByRole(roleId: string) {
    const roleMap = await this.prisma.roleTopicMap.findMany({
      where: { targetRoleId: roleId },
      include: {
        topic: {
          include: {
            domain: true,
            dependencies: true,
            learningTasks: true,
            learningResources: true,
          },
        },
      },
      orderBy: { priorityOrder: 'asc' },
    });

    if (roleMap.length === 0) {
      throw new NotFoundException('No topics found for this role');
    }

    const topicsByDomain: Record<string, any[]> = {};

    for (const map of roleMap) {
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
        tasksCount: topic.learningTasks.length,
        resourcesCount: topic.learningResources.length,
      });
    }

    return Object.keys(topicsByDomain).map((domain) => ({
      domain,
      topics: topicsByDomain[domain],
    }));
  }

  async getTopicDetail(topicId: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { id: topicId },
      include: {
        domain: true,
        learningTasks: {
          orderBy: { sequenceOrder: 'asc' },
        },
        learningResources: true,
        dependencies: true,
      },
    });

    if (!topic) {
      throw new NotFoundException('Topic not found');
    }

    return topic;
  }

  async getSkillDomains() {
    const domains = await this.prisma.skillDomain.findMany({
      include: {
        topics: {
          select: {
            id: true,
            name: true,
            slug: true,
            estimatedHours: true,
          },
        },
      },
      orderBy: { displayOrder: 'asc' },
    });

    return domains;
  }
}
