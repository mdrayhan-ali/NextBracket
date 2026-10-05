import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';

import { PrismaModule } from './prisma/prisma.module.js';
import { RedisModule } from './common/redis/redis.module.js';

import { AuthModule } from './modules/auth/auth.module.js';
import { ProfileModule } from './modules/profile/profile.module.js';
import { TargetRoleModule } from './modules/target-role/target-role.module.js';
import { CurriculumModule } from './modules/curriculum/curriculum.module.js';
import { ExamModule } from './modules/exam/exam.module.js';
import { RoadmapModule } from './modules/roadmap/roadmap.module.js';
import { DailyPlanModule } from './modules/daily-plan/daily-plan.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { AchievementsModule } from './modules/achievements/achievements.module.js';
import { CertificatesModule } from './modules/certificates/certificates.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { AiUsageModule } from './modules/ai-usage/ai-usage.module.js';
import { SkillGapModule } from './modules/skill-gap/skill-gap.module.js';
import { TimeCommitmentModule } from './modules/time-commitment/time-commitment.module.js';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';

import { LearningModule } from './modules/learning/learning.module.js';
import { RemediationModule } from './modules/remediation/remediation.module.js';
import { CodeExecutionModule } from './modules/code-execution/code-execution.module.js';
import { CsrfGuard } from './common/guards/csrf.guard.js';
import { HealthController } from './health.controller.js';
import { RateLimitGuard } from './common/guards/rate-limit.guard.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    PrismaModule,
    RedisModule,

    AuthModule,
    ProfileModule,
    TargetRoleModule,
    CurriculumModule,
    ExamModule,
    RoadmapModule,
    DailyPlanModule,
    ProjectsModule,
    AchievementsModule,
    CertificatesModule,
    DashboardModule,
    AiUsageModule,
    SkillGapModule,
    TimeCommitmentModule,
    LearningModule,
    RemediationModule,
    CodeExecutionModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
  controllers: [HealthController],
})
export class AppModule {}
