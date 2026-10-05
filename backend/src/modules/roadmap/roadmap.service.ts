import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { TopicStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GenerateRoadmapDto } from './dto/generate-roadmap.dto.js';

@Injectable()
export class RoadmapService {
  constructor(private prisma: PrismaService) {}

  async generateRoadmap(userId: string, dto: GenerateRoadmapDto) {
    const existing = await this.prisma.roadmap.findFirst({
      where: { userId, targetRoleId: dto.targetRoleId, status: 'ACTIVE' },
    });

    if (existing) {
      await this.prisma.roadmap.update({
        where: { id: existing.id },
        data: { status: 'ARCHIVED' },
      });
    }

    const roleTopics = await this.prisma.roleTopicMap.findMany({
      where: { targetRoleId: dto.targetRoleId, importance: 'CORE' },
      include: { topic: { include: { dependencies: true, domain: true } } },
      orderBy: { priorityOrder: 'asc' },
    });

    if (roleTopics.length === 0) {
      throw new BadRequestException('Role has no CORE topics assigned');
    }

    // ── Load exam scores ─────────────────────────────────────────────
    let resultBreakdown: any[] = [];
    let overallScore = 0;
    let userLevel = 'BEGINNER';

    if (dto.examId) {
      const exam = await this.prisma.exam.findFirst({
        where: { id: dto.examId, userId },
      });
      if (exam && exam.resultBreakdown) {
        resultBreakdown = exam.resultBreakdown as any[];
        overallScore = exam.overallScore || 0;
        userLevel = exam.level || 'BEGINNER';
      }
    }

    const topicsMap = new Map(roleTopics.map((rt) => [rt.topicId, rt.topic]));
    const topicWithoutPrerequisite = roleTopics.find((rt) =>
      rt.topic.dependencies.some((dependency) =>
        !topicsMap.has(dependency.prerequisiteTopicId),
      ),
    );
    if (topicWithoutPrerequisite) {
      throw new BadRequestException(
        `Goal curriculum is missing a prerequisite for ${topicWithoutPrerequisite.topic.name}`,
      );
    }

    // Estimate effort deterministically. A diagnostic score can discount the
    // effort for its own topic, but never erase it entirely. AI may later add
    // explanatory copy; it is not an authority for scheduling or effort.
    const effortByTopic = new Map<string, number>();
    const priorityByTopic = new Map<string, string>();
    for (const rt of roleTopics) {
      const score = resultBreakdown.find((item: any) => item.topicId === rt.topicId)?.score ?? 0;
      const demonstratedCompetency = Math.max(0, Math.min(1, Number(score) / 100));
      const remainingFraction = 1 - demonstratedCompetency * 0.6;
      effortByTopic.set(rt.topicId, Math.round(rt.topic.estimatedHours * remainingFraction * 10) / 10);
      priorityByTopic.set(rt.topicId, score < 40 ? 'critical' : score >= 80 ? 'fast_track' : 'normal');
    }

    // ── Topological sort (Kahn's algorithm) ──────────────────────────
    const inDegree = new Map<string, number>();
    const graph = new Map<string, string[]>();

    for (const topicId of topicsMap.keys()) {
      inDegree.set(topicId, 0);
      graph.set(topicId, []);
    }

    for (const rt of roleTopics) {
      for (const dep of rt.topic.dependencies) {
        if (topicsMap.has(dep.prerequisiteTopicId)) {
          graph.get(dep.prerequisiteTopicId)!.push(rt.topicId);
          inDegree.set(rt.topicId, inDegree.get(rt.topicId)! + 1);
        }
      }
    }

    const queue: string[] = [];
    for (const [topicId, deg] of inDegree.entries()) {
      if (deg === 0) queue.push(topicId);
    }

    const sortedTopicIds: string[] = [];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      sortedTopicIds.push(curr);
      for (const neighbor of graph.get(curr)!) {
        inDegree.set(neighbor, inDegree.get(neighbor)! - 1);
        if (inDegree.get(neighbor) === 0) queue.push(neighbor);
      }
    }

    if (sortedTopicIds.length !== topicsMap.size) {
      throw new BadRequestException('Cyclic dependency detected in topics');
    }

    // ── Calculate total hours from the seeded curriculum + diagnostic ──
    let estimatedTotalHours = 0;
    for (const topicId of sortedTopicIds) {
      const topic = topicsMap.get(topicId)!;
      estimatedTotalHours += effortByTopic.get(topicId) ?? topic.estimatedHours;
    }

    const weeklyMinutes = dto.minutesPerDay * dto.daysPerWeek;
    const weeklyHours = weeklyMinutes / 60;
    const estimatedWeeks = (estimatedTotalHours * 1.15) / weeklyHours;
    const estimatedDays = Math.ceil(estimatedWeeks * 7);
    const estimatedCompletionDate = new Date(Date.now() + estimatedDays * 86400000);

    // ── Create Roadmap ───────────────────────────────────────────────
    const roadmap = await this.prisma.roadmap.create({
      data: {
        userId,
        targetRoleId: dto.targetRoleId,
        status: 'ACTIVE',
        availableMinutesPerDay: dto.minutesPerDay,
        learningDaysPerWeek: dto.daysPerWeek,
        targetDeadline: dto.targetDeadline ? new Date(dto.targetDeadline) : null,
        estimatedTotalHours,
        estimatedCompletionDate,
        actualAvgMinutesPerDay: 0,
        overallProgressPct: 0,
      },
    });

    await this.prisma.activityEvent.create({
      data: {
        userId,
        eventType: 'ROADMAP_GENERATED',
        metadata: { roadmapId: roadmap.id, overallScore, userLevel },
      },
    });

    // ── Create RoadmapTopics ──────────────────────────────────────────
    const roadmapTopicsData = sortedTopicIds.map((topicId, idx) => {
      const topic = topicsMap.get(topicId)!;
      const isUnlocked = topic.dependencies.length === 0;
      return {
        roadmapId: roadmap.id,
        topicId,
        status: isUnlocked ? TopicStatus.IN_PROGRESS : TopicStatus.LOCKED,
        sequenceOrder: idx + 1,
        remainingHours: effortByTopic.get(topicId) ?? topic.estimatedHours,
        unlockedAt: isUnlocked ? new Date() : null,
      };
    });

    await this.prisma.roadmapTopic.createMany({
      data: roadmapTopicsData,
    });
    await this.prisma.goalEnrollment.updateMany({
      where: {
        userId,
        targetRoleId: dto.targetRoleId,
        status: { in: ['ASSESSMENT_PENDING', 'PLANNING'] },
      },
      data: { status: 'ACTIVE' },
    });

    // Return the deterministic plan and the per-topic effort used to estimate it.
    const topics = await this.prisma.roadmapTopic.findMany({
      where: { roadmapId: roadmap.id },
      include: { topic: { include: { domain: true } } },
      orderBy: { sequenceOrder: 'asc' },
    });

    return {
      id: roadmap.id,
      estimatedTotalHours,
      estimatedCompletionDate,
      topics: topics.map((rt) => ({
        id: rt.id,
        topicId: rt.topicId,
        status: rt.status,
        sequenceOrder: rt.sequenceOrder,
        topic: rt.topic,
        remainingHours: effortByTopic.get(rt.topicId) ?? rt.topic.estimatedHours,
        priority: priorityByTopic.get(rt.topicId) ?? 'normal',
      })),
    };
  }

  async getCurrentRoadmap(userId: string) {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: {
        topics: {
          orderBy: { sequenceOrder: 'asc' },
          include: {
            topic: {
              include: { domain: true },
            },
          },
        },
      },
    });

    if (!roadmap) {
      throw new NotFoundException('No active roadmap found');
    }

    return roadmap;
  }

  async getTopicStatus(userId: string, topicId: string) {
    const roadmapTopic = await this.prisma.roadmapTopic.findFirst({
      where: {
        topicId,
        roadmap: { userId, status: 'ACTIVE' },
      },
    });

    if (!roadmapTopic) {
      throw new NotFoundException('Topic not found in active roadmap');
    }

    return {
      status: roadmapTopic.status,
      unlockedAt: roadmapTopic.unlockedAt,
      masteredAt: roadmapTopic.masteredAt,
    };
  }

  async replanRoadmap(userId: string) {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: { topics: { include: { topic: true } } },
    });

    if (!roadmap) {
      throw new NotFoundException('No active roadmap found');
    }

    const remainingTopics = roadmap.topics.filter(rt => rt.status !== 'MASTERED');
    const remainingHours = remainingTopics.reduce(
      (sum, rt) => sum + (rt.remainingHours ?? rt.topic.estimatedHours ?? 0),
      0,
    );

    const weeklyHours = (roadmap.availableMinutesPerDay * roadmap.learningDaysPerWeek) / 60;
    const estimatedWeeks = (remainingHours * 1.15) / weeklyHours;
    const estimatedDays = Math.ceil(estimatedWeeks * 7);
    const newEstimatedDate = new Date(Date.now() + estimatedDays * 86400000);

    const updated = await this.prisma.roadmap.update({
      where: { id: roadmap.id },
      data: { estimatedCompletionDate: newEstimatedDate },
    });

    await this.prisma.activityEvent.create({
      data: {
        userId,
        eventType: 'ROADMAP_REPLANNED',
        metadata: { roadmapId: roadmap.id, reason: 'Manual replan requested' },
      },
    });

    return {
      roadmap: updated,
      explanation: `Roadmap has been replanned. Estimated completion is now ${newEstimatedDate.toLocaleDateString()}.`,
    };
  }
}
