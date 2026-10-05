import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class AchievementsService {
  private readonly logger = new Logger(AchievementsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getAllBadges() {
    return this.prisma.badge.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async getUserBadges(userId: string) {
    return this.prisma.userBadge.findMany({
      where: { userId },
      include: { badge: true },
      orderBy: { earnedAt: 'desc' },
    });
  }

  async evaluateBadges(userId: string) {
    this.logger.debug(`Evaluating badges for user ${userId}`);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        exams: true,
        profile: true,
        goalEnrollments: {
          include: { targetRole: { select: { slug: true } } },
        },
        roadmaps: {
          include: { topics: { select: { status: true } } },
        },
        projectSubmissions: {
          select: { status: true },
        },
        activityEvents: {
          select: { eventType: true },
        },
      }
    });
    if (!user) throw new NotFoundException('User not found');

    const allBadges = await this.prisma.badge.findMany();
    const existingUserBadges = await this.prisma.userBadge.findMany({
      where: { userId },
      select: { badgeId: true }
    });
    const earnedBadgeIds = new Set(existingUserBadges.map(ub => ub.badgeId));

    const satisfiedCriteria = new Set<string>();
    if (user.exams.some((exam) =>
      exam.examType === 'DIAGNOSTIC' && exam.status === 'COMPLETED',
    )) {
      satisfiedCriteria.add('DIAGNOSTIC_COMPLETED');
    }
    if (user.activityEvents.some((event) => event.eventType === 'ROADMAP_GENERATED')) {
      satisfiedCriteria.add('ROADMAP_GENERATED');
    }
    if (user.roadmaps.some((roadmap) =>
      roadmap.topics.some((topic) => topic.status === 'MASTERED'),
    )) {
      satisfiedCriteria.add('FIRST_TOPIC_MASTERED');
    }
    if ((user.profile?.streakDays || 0) >= 7) satisfiedCriteria.add('STREAK_7');
    if ((user.profile?.streakDays || 0) >= 30) satisfiedCriteria.add('STREAK_30');
    if (user.exams.some((exam) =>
      exam.examType === 'TOPIC_MASTERY'
      && exam.status === 'PASSED'
      && exam.overallScore !== null
      && exam.overallScore >= 90
      && exam.attemptNumber === 1,
    )) {
      satisfiedCriteria.add('PERFECT_MASTERY');
    }
    if (user.projectSubmissions.some((submission) => submission.status === 'APPROVED')) {
      satisfiedCriteria.add('PROJECT_APPROVED');
    }
    for (const enrollment of user.goalEnrollments) {
      if (enrollment.status === 'MASTERED') {
        satisfiedCriteria.add(
          `GOAL_MASTERY_${enrollment.targetRole.slug.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        );
      }
    }

    const newBadges = allBadges
      .filter((badge) =>
        satisfiedCriteria.has(badge.criteriaType)
        && !earnedBadgeIds.has(badge.id),
      )
      .map((badge) => badge.id);

    if (newBadges.length > 0) {
      const awarded = await this.prisma.$transaction(async (tx) => {
        let count = 0;
        for (const badgeId of newBadges) {
          const created = await tx.userBadge.createMany({
            data: [{ userId, badgeId }],
            skipDuplicates: true,
          });
          if (created.count > 0) {
            count += created.count;
            await tx.activityEvent.create({
              data: {
                userId,
                eventType: 'BADGE_EARNED',
                metadata: { badgeId },
              },
            });
          }
        }
        return count;
      });
      this.logger.log(`Awarded ${awarded} new badges to user ${userId}`);
      return { awarded };
    }

    return { awarded: 0 };
  }
}
