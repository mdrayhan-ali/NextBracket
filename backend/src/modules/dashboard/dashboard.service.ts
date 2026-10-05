import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardData(userId: string) {
    // 1. User + Profile
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, email: true },
    });

    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { currentTargetRole: true },
    });

    // 2. Active Roadmap
    const activeRoadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: {
        targetRole: true,
        topics: {
          include: { topic: { include: { domain: true } } },
          orderBy: { sequenceOrder: 'asc' },
        },
      },
    });

    // 3. Today's Plan task counts
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todaysPlan = await this.prisma.dailyPlan.findFirst({
      where: { userId, planDate: { gte: today } },
      include: { tasks: true },
      orderBy: { planDate: 'asc' },
    });
    const completedTasks = todaysPlan?.tasks.filter(t => t.status === 'COMPLETED').length ?? 0;
    const totalTasks = todaysPlan?.tasks.length ?? 0;

    // 4. Weekly activity — count ActivityEvents per weekday (last 7 days)
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);
    const recentEvents = await this.prisma.activityEvent.findMany({
      where: { userId, occurredAt: { gte: weekStart } },
      orderBy: { occurredAt: 'asc' },
    });
    // Index 0 = Mon, 6 = Sun relative to today's week
    const weeklyActivity = [0, 0, 0, 0, 0, 0, 0];
    for (const ev of recentEvents) {
      const day = ev.occurredAt.getDay(); // 0=Sun, 1=Mon...
      const idx = day === 0 ? 6 : day - 1; // remap to Mon=0
      weeklyActivity[idx] += 1;
    }

    // 5. Skill domain progress from roadmap
    const domainMap: Record<string, { total: number; mastered: number }> = {};
    if (activeRoadmap) {
      for (const rt of activeRoadmap.topics) {
        const domain = rt.topic.domain?.name || 'General';
        if (!domainMap[domain]) domainMap[domain] = { total: 0, mastered: 0 };
        domainMap[domain].total += 1;
        if (rt.status === 'MASTERED') domainMap[domain].mastered += 1;
      }
    }
    const skills = Object.entries(domainMap).map(([name, { total, mastered }]) => ({
      name,
      progress: total > 0 ? Math.round((mastered / total) * 100) : 0,
    }));

    // 6. Recent activity feed (last 6 events)
    const recentActivityEvents = await this.prisma.activityEvent.findMany({
      where: { userId },
      orderBy: { occurredAt: 'desc' },
      take: 6,
      include: { topic: { select: { name: true } } },
    });
    const recentActivity = recentActivityEvents.map(ev => ({
      type: ev.eventType.toLowerCase().includes('mastery') ? 'completion'
           : ev.eventType.toLowerCase().includes('diagnostic') ? 'quiz' : 'learn',
      text: ev.topic
        ? `${ev.topic.name} — ${ev.eventType.replace(/_/g, ' ').toLowerCase()}`
        : ev.eventType.replace(/_/g, ' ').toLowerCase(),
    }));

    return {
      user: { name: user?.fullName || 'Learner', email: user?.email },
      stats: {
        completedTasks,
        totalTasks,
        progress: activeRoadmap?.overallProgressPct ?? 0,
        streak: profile?.streakDays ?? 0,
        learningHours: Math.round((profile?.totalLearningMinutes ?? 0) / 60),
      },
      skills,
      weeklyActivity,
      recentActivity,
      roadmap: activeRoadmap ? {
        id: activeRoadmap.id,
        targetRole: activeRoadmap.targetRole.name,
        overallProgressPct: activeRoadmap.overallProgressPct,
        estimatedCompletionDate: activeRoadmap.estimatedCompletionDate,
      } : null,
    };
  }
}
