import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import crypto from 'crypto';

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyCertificates(userId: string) {
    return this.prisma.certificate.findMany({
      where: { userId },
      include: { targetRole: true },
      orderBy: { issuedAt: 'desc' },
    });
  }

  async getEligibility(userId: string, targetRoleId: string) {
    const [enrollment, coreTopics, roadmap, projects, finalAssessment, existingCertificate] = await Promise.all([
      this.prisma.goalEnrollment.findUnique({
        where: { userId_targetRoleId: { userId, targetRoleId } },
        select: { status: true },
      }),
      this.prisma.roleTopicMap.findMany({
        where: { targetRoleId, importance: 'CORE' },
        select: { topicId: true },
      }),
      this.prisma.roadmap.findFirst({
        where: { userId, targetRoleId, status: 'ACTIVE' },
        include: { topics: { select: { topicId: true, status: true } } },
      }),
      this.prisma.project.findMany({
        where: { targetRoleId },
        select: {
          submissions: {
            where: { userId },
            orderBy: { submittedAt: 'desc' },
            take: 1,
            select: { status: true },
          },
        },
      }),
      this.prisma.exam.findFirst({
        where: {
          userId,
          targetRoleId,
          examType: 'FINAL_GOAL',
          status: 'PASSED',
        },
        select: { id: true },
      }),
      this.prisma.certificate.findUnique({
        where: { userId_targetRoleId: { userId, targetRoleId } },
        select: { status: true, certificateCode: true },
      }),
    ]);
    const requiredTopicIds = coreTopics.map((topic) => topic.topicId);
    const learningTasks = requiredTopicIds.length
      ? await this.prisma.learningTask.findMany({
        where: { topicId: { in: requiredTopicIds } },
        select: { id: true },
      })
      : [];
    const completedTasks = learningTasks.length
      ? await this.prisma.dailyPlanTask.findMany({
        where: {
          dailyPlan: { userId },
          learningTaskId: { in: learningTasks.map((task) => task.id) },
          status: 'COMPLETED',
        },
        select: { learningTaskId: true },
        distinct: ['learningTaskId'],
      })
      : [];
    const completedTaskIds = new Set(completedTasks.map((task) => task.learningTaskId));
    const allTopicsMastered = requiredTopicIds.length > 0
      && requiredTopicIds.every((topicId) =>
        roadmap?.topics.some((topic) => topic.topicId === topicId && topic.status === 'MASTERED'),
      );
    const allUnitsCompleted = learningTasks.length > 0
      && learningTasks.every((task) => completedTaskIds.has(task.id));
    const allProjectsApproved = projects.length > 0
      && projects.every((project) => project.submissions[0]?.status === 'APPROVED');
    const requirements = [
      { id: 'skills', label: 'All required skills mastered', completed: allTopicsMastered },
      { id: 'units', label: 'Required learning units completed', completed: allUnitsCompleted },
      { id: 'projects', label: 'Required projects approved', completed: allProjectsApproved },
      { id: 'final-assessment', label: 'Final goal assessment passed', completed: Boolean(finalAssessment) },
      { id: 'goal', label: 'Goal marked as mastered', completed: enrollment?.status === 'MASTERED' },
    ];

    return {
      eligible: requirements.every((requirement) => requirement.completed)
        && existingCertificate?.status !== 'REVOKED',
      requirements,
      certificate: existingCertificate,
    };
  }

  async issueCertificate(
    userId: string,
    targetRoleId: string,
    details: { fatherName?: string; motherName?: string; institution?: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.certificate.findUnique({
        where: { userId_targetRoleId: { userId, targetRoleId } },
      });
      if (existing) {
        if (existing.status === 'REVOKED') {
          throw new BadRequestException('This certificate has been revoked');
        }
        return existing;
      }

      const enrollment = await tx.goalEnrollment.findUnique({
        where: { userId_targetRoleId: { userId, targetRoleId } },
      });
      if (enrollment?.status !== 'MASTERED') {
        throw new BadRequestException('This goal is not eligible for a certificate');
      }

      const [roleTopics, roadmap, projects, finalAssessment, role] = await Promise.all([
        tx.roleTopicMap.findMany({
          where: { targetRoleId, importance: 'CORE' },
          select: { topicId: true },
        }),
        tx.roadmap.findFirst({
          where: { userId, targetRoleId, status: 'ACTIVE' },
          include: { topics: true },
        }),
        tx.project.findMany({
          where: { targetRoleId },
          select: {
            submissions: {
              where: { userId },
              orderBy: { submittedAt: 'desc' },
              take: 1,
              select: { status: true },
            },
          },
        }),
        tx.exam.findFirst({
          where: {
            userId,
            targetRoleId,
            examType: 'FINAL_GOAL',
            status: 'PASSED',
          },
          orderBy: { completedAt: 'desc' },
          select: { overallScore: true },
        }),
        tx.targetRole.findUnique({
          where: { id: targetRoleId },
          select: { slug: true },
        }),
      ]);

      if (!role || roleTopics.length === 0 || !roadmap) {
        throw new BadRequestException('Required goal completion records are missing');
      }
      if (roleTopics.some((requiredTopic) =>
        !roadmap.topics.some((topic) =>
          topic.topicId === requiredTopic.topicId && topic.status === 'MASTERED',
        ),
      )) {
        throw new BadRequestException('Not all required core topics are mastered');
      }
      if (
        projects.length === 0
        || projects.some((project) => project.submissions[0]?.status !== 'APPROVED')
      ) {
        throw new BadRequestException('Every required project must be approved');
      }
      if (!finalAssessment || finalAssessment.overallScore === null) {
        throw new BadRequestException('The final goal assessment has not been passed');
      }

      const roleCode = role.slug === 'backend-dev'
        ? 'BE'
        : role.slug === 'ml-engineer'
          ? 'ML'
          : role.slug.split('-').map((part) => part[0]).join('').toUpperCase();
      const certificateCode = `NB-${roleCode}-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      return tx.certificate.upsert({
        where: { userId_targetRoleId: { userId, targetRoleId } },
        update: {},
        create: {
          userId,
          targetRoleId,
          certificateCode,
          finalMasteryPct: finalAssessment.overallScore,
          fatherName: details.fatherName,
          motherName: details.motherName,
          institution: details.institution,
        },
      });
    });
  }

  async verifyCertificate(code: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { certificateCode: code },
      include: {
        user: { select: { fullName: true } },
        targetRole: { select: { name: true } },
      },
    });

    // This route is public. Do not return email, parental details,
    // institution, learning history, or internal database identifiers.
    if (!cert) {
      return { status: 'NOT_FOUND' as const };
    }

    return {
      status: cert.status,
      certificateId: cert.certificateCode,
      recipient: cert.user.fullName ?? 'NextBracket Learner',
      goal: cert.targetRole.name,
      issueDate: cert.issuedAt,
      issuedBy: 'NextBracket',
    };
  }

  async revokeCertificate(certificateId: string) {
    const certificate = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
    });
    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }
    if (certificate.status === 'REVOKED') {
      return certificate;
    }
    return this.prisma.certificate.update({
      where: { id: certificateId },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
  }
}
