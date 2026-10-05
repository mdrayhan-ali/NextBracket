import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CertificatesService } from './certificates.service.js';

describe('CertificatesService', () => {
  const tx = {
    certificate: { findUnique: vi.fn(), upsert: vi.fn() },
    goalEnrollment: { findUnique: vi.fn() },
    roleTopicMap: { findMany: vi.fn() },
    roadmap: { findFirst: vi.fn() },
    project: { findMany: vi.fn() },
    exam: { findFirst: vi.fn() },
    targetRole: { findUnique: vi.fn() },
  };
  const prisma = {
    certificate: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    goalEnrollment: { findUnique: vi.fn() },
    roleTopicMap: { findMany: vi.fn() },
    roadmap: { findFirst: vi.fn() },
    project: { findMany: vi.fn() },
    exam: { findFirst: vi.fn() },
    learningTask: { findMany: vi.fn() },
    dailyPlanTask: { findMany: vi.fn() },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
  };
  const service = new CertificatesService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns NOT_FOUND without disclosing private details', async () => {
    prisma.certificate.findUnique.mockResolvedValue(null);

    await expect(service.verifyCertificate('missing-id')).resolves.toEqual({
      status: 'NOT_FOUND',
    });
  });

  it('requires goal mastery before certificate generation', async () => {
    tx.certificate.findUnique.mockResolvedValue(null);
    tx.goalEnrollment.findUnique.mockResolvedValue({ status: 'ACTIVE' });

    await expect(service.issueCertificate('user', 'goal', {})).rejects.toThrow(
      'This goal is not eligible for a certificate',
    );
    expect(tx.certificate.upsert).not.toHaveBeenCalled();
  });

  it('reports eligibility only when each server-owned requirement is met', async () => {
    prisma.goalEnrollment.findUnique.mockResolvedValue({ status: 'MASTERED' });
    prisma.roleTopicMap.findMany.mockResolvedValue([{ topicId: 'topic' }]);
    prisma.roadmap.findFirst.mockResolvedValue({
      topics: [{ topicId: 'topic', status: 'MASTERED' }],
    });
    prisma.project.findMany.mockResolvedValue([{ submissions: [{ status: 'APPROVED' }] }]);
    prisma.exam.findFirst.mockResolvedValue({ id: 'final-exam' });
    prisma.learningTask.findMany.mockResolvedValue([{ id: 'task' }]);
    prisma.dailyPlanTask.findMany.mockResolvedValue([{ learningTaskId: 'task' }]);

    await expect(service.getEligibility('user', 'goal')).resolves.toEqual({
      eligible: true,
      certificate: null,
      requirements: [
        { id: 'skills', label: 'All required skills mastered', completed: true },
        { id: 'units', label: 'Required learning units completed', completed: true },
        { id: 'projects', label: 'Required projects approved', completed: true },
        { id: 'final-assessment', label: 'Final goal assessment passed', completed: true },
        { id: 'goal', label: 'Goal marked as mastered', completed: true },
      ],
    });
  });
});
