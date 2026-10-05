import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class SkillGapService {
  constructor(private prisma: PrismaService) {}

  async calculateSkillGap(userId: string, roleId: string, examId?: string) {
    let resultBreakdown: any[] = [];

    if (examId) {
      const exam = await this.prisma.exam.findFirst({
        where: { id: examId, userId, targetRoleId: roleId, examType: 'DIAGNOSTIC' },
      });
      if (exam && exam.resultBreakdown) {
        resultBreakdown = exam.resultBreakdown as any[];
      }
    }

    const roleTopicMaps = await this.prisma.roleTopicMap.findMany({
      where: { targetRoleId: roleId, importance: 'CORE' },
      include: {
        topic: {
          include: { domain: true },
        },
      },
    });

    if (roleTopicMaps.length === 0) {
      throw new NotFoundException('Role has no CORE topics');
    }

    let totalRequiredHours = 0;
    let totalRemainingHours = 0;
    const gaps = [];

    for (const map of roleTopicMaps) {
      const topic = map.topic;
      const estimatedHours = topic.estimatedHours || 0;
      totalRequiredHours += estimatedHours;

      const breakdownItem = resultBreakdown.find((b) => b.topicId === topic.id);
      const userScore = breakdownItem ? breakdownItem.score : null;

      // Assessment evidence lowers effort but never claims that a single
      // diagnostic has fully replaced deliberate learning and mastery.
      let gapFraction = 1.0;
      if (userScore !== null) {
        gapFraction = Math.max(0.4, 1 - (userScore / 100) * 0.6);
      }

      const remainingHours = estimatedHours * gapFraction;
      totalRemainingHours += remainingHours;

      gaps.push({
        topicId: topic.id,
        topicName: topic.name,
        domainName: topic.domain?.name || 'Uncategorized',
        estimatedHours,
        userScore,
        gapFraction,
        remainingHours,
      });
    }

    const sortedByScoreDesc = [...gaps].filter(g => g.userScore !== null).sort((a, b) => b.userScore! - a.userScore!);
    const sortedByGapDesc = [...gaps].sort((a, b) => b.gapFraction - a.gapFraction);

    return {
      totalRequiredHours,
      totalRemainingHours,
      topStrengths: sortedByScoreDesc.slice(0, 3).map(g => ({ topicName: g.topicName, score: g.userScore })),
      topGaps: sortedByGapDesc.slice(0, 3).map(g => ({ topicName: g.topicName, gapFraction: g.gapFraction })),
      gaps,
    };
  }

  async estimateEffort(userId: string, roleId: string, examId?: string) {
    const fullGap = await this.calculateSkillGap(userId, roleId, examId);
    return {
      totalRemainingHours: fullGap.totalRemainingHours,
      skillGaps: fullGap.gaps.map((g) => ({
        topicId: g.topicId,
        topicName: g.topicName,
        remainingHours: g.remainingHours,
      })),
    };
  }
}
