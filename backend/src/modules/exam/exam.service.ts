import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ExamStatus, MasteryLevel, Prisma } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StartDiagnosticDto } from './dto/start-diagnostic.dto.js';
import { SubmitAnswerDto } from './dto/submit-answer.dto.js';
import { StartMasteryDto } from './dto/start-mastery.dto.js';
import { StartQuickCheckDto } from './dto/start-quick-check.dto.js';

interface CuratedQuestion {
  topicId: string;
  difficulty: number;
  questionText: string;
  options: Record<string, string>;
  correctOption: string;
  aiRawResponse?: Prisma.InputJsonValue | null;
}

function isCuratedQuestion(value: unknown): value is CuratedQuestion {
  if (!value || typeof value !== 'object') return false;
  const question = value as Record<string, unknown>;
  if (
    typeof question.topicId !== 'string'
    || typeof question.difficulty !== 'number'
    || !Number.isInteger(question.difficulty)
    || question.difficulty < 1
    || question.difficulty > 5
    || typeof question.questionText !== 'string'
    || !question.questionText.trim()
    || typeof question.correctOption !== 'string'
    || !question.options
    || typeof question.options !== 'object'
    || Array.isArray(question.options)
  ) {
    return false;
  }
  const options = question.options as Record<string, unknown>;
  return Object.keys(options).length >= 2
    && Object.values(options).every((option) => typeof option === 'string')
    && Object.prototype.hasOwnProperty.call(options, question.correctOption);
}

@Injectable()
export class ExamService {
  private readonly logger = new Logger(ExamService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Only reviewed question-bank entries are scored. AI-generated answer keys
   * are not accepted as authoritative assessment content.
   */
  private async curatedQuestions(topicIds: string[], count: number, difficulty?: number): Promise<CuratedQuestion[]> {
    try {
      const file = process.env.QUESTION_POOL_PATH
        || path.join(process.cwd(), 'prisma', 'question-pool.json');
      const raw = await readFile(file, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error('Question pool must be a JSON array');
      }
      const pool = parsed.filter(isCuratedQuestion);
      const candidates = pool.filter((question) =>
        topicIds.includes(question.topicId) && (!difficulty || question.difficulty <= difficulty),
      );
      for (let index = candidates.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
      }
      return candidates.slice(0, count).map((question) => ({
        ...question,
        aiRawResponse: null,
      }));
    } catch (error) {
      this.logger.error(
        'Unable to load the reviewed question pool',
        error instanceof Error ? error.stack : String(error),
      );
      return [];
    }
  }

  private async generateAiQuestions(
    goal: string,
    topics: Array<{ id: string; name: string }>,
    count = 20,
  ): Promise<CuratedQuestion[]> {
    const easyCount = Math.ceil(count * 0.3);
    const mediumEnd = easyCount + Math.ceil(count * 0.5);
    const blueprint = Array.from({ length: count }, (_, index) => {
      const difficulty = index < easyCount ? 1 : index < mediumEnd ? 2 : 3;
      const topic = topics[index % topics.length];
      return {
        question_number: index + 1,
        topic_id: topic.id,
        skill: topic.name,
        difficulty,
        concept: `Core ${topic.name} diagnostic competency`,
      };
    });
    const baseUrl = process.env.AI_SERVICE_URL;
    if (!baseUrl) return [];
    const response = await fetch(`${baseUrl}/v1/generate/assessment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal, questions: blueprint }),
    });
    if (!response.ok) throw new Error(`AI assessment service returned ${response.status}`);
    const payload = await response.json() as { questions?: unknown };
    if (!Array.isArray(payload.questions) || payload.questions.length !== 20) {
      throw new Error('AI assessment must contain exactly 20 questions');
    }
    const blueprintByNumber = new Map(blueprint.map((item) => [item.question_number, item]));
    const topicIds = new Set(topics.map((topic) => topic.id));
    const seen = new Set<string>();
    return payload.questions.map((value) => {
      if (!value || typeof value !== 'object') throw new Error('Invalid AI question');
      const q = value as Record<string, unknown>;
      const number = Number(q.question_number);
      const spec = blueprintByNumber.get(number);
      const options = q.options;
      if (!spec || typeof q.question_text !== 'string' || !q.question_text.trim()
        || !topicIds.has(String(q.topic_id)) || !options || typeof options !== 'object'
        || Array.isArray(options) || typeof q.correct_option !== 'string') {
        throw new Error('AI question failed structural validation');
      }
      const optionMap = options as Record<string, unknown>;
      if (Object.keys(optionMap).sort().join(',') !== 'A,B,C,D'
        || Object.values(optionMap).some((option) => typeof option !== 'string')
        || !['A', 'B', 'C', 'D'].includes(q.correct_option)) {
        throw new Error('AI question must have exactly four valid options');
      }
      const fingerprint = String(q.question_text).trim().toLowerCase().replace(/\W+/g, ' ');
      if (seen.has(fingerprint)) throw new Error('AI generated duplicate questions');
      seen.add(fingerprint);
      return {
        topicId: String(q.topic_id),
        difficulty: spec.difficulty,
        questionText: String(q.question_text).trim(),
        options: optionMap as Record<string, string>,
        correctOption: String(q.correct_option),
        aiRawResponse: JSON.parse(JSON.stringify(q)) as Prisma.InputJsonObject,
      };
    });
  }

  async startDiagnostic(userId: string, dto: StartDiagnosticDto) {
    const existing = await this.prisma.exam.findFirst({
      where: {
        userId,
        targetRoleId: dto.targetRoleId,
        examType: 'DIAGNOSTIC',
        status: 'IN_PROGRESS',
      },
    });

    if (existing) {
      const createdQuestions = await this.prisma.examQuestion.findMany({
        where: { examId: existing.id },
        orderBy: { sequenceNo: 'asc' },
      });
      return {
        examId: existing.id,
        questions: createdQuestions.map((q) => ({
          id: q.id,
          sequenceNo: q.sequenceNo,
          topicId: q.topicId,
          difficulty: q.difficulty,
          questionText: q.questionText,
          options: q.options,
        })),
      };
    }

    const roleTopicsWithDetails = await this.prisma.roleTopicMap.findMany({
      where: { targetRoleId: dto.targetRoleId },
      include: { topic: true }
    });

    if (roleTopicsWithDetails.length === 0) {
      throw new BadRequestException('Role has no topics assigned');
    }

    const roleTopicIds = roleTopicsWithDetails.map((roleTopic) => roleTopic.topicId);
    let selected = await this.curatedQuestions(roleTopicIds, 20, 3);
    if (selected.length < 20) {
      try {
        selected = await this.generateAiQuestions(
          (await this.prisma.targetRole.findUnique({ where: { id: dto.targetRoleId }, select: { name: true } }))?.name
            || 'Selected career goal',
          roleTopicsWithDetails.map(({ topic }) => ({ id: topic.id, name: topic.name })),
          20,
        );
      } catch (error) {
        this.logger.error('AI diagnostic generation failed', error instanceof Error ? error.stack : String(error));
      }
    }
    if (selected.length < 20) {
      throw new BadRequestException('Twenty reviewed diagnostic questions are not available for this goal');
    }

    const exam = await this.prisma.exam.create({
      data: {
        userId,
        targetRoleId: dto.targetRoleId,
        examType: 'DIAGNOSTIC',
        status: 'IN_PROGRESS',
        level: 'BEGINNER',
        passingThresholdPct: 0,
      },
    });

    const examQuestionsData = selected.map((q, i) => ({
      examId: exam.id,
      sequenceNo: i + 1,
      topicId: q.topicId,
      difficulty: q.difficulty,
      questionText: q.questionText,
      options: q.options,
      correctOption: q.correctOption,
      aiRawResponse: {},
    }));

    await this.prisma.examQuestion.createMany({
      data: examQuestionsData,
    });

    const createdQuestions = await this.prisma.examQuestion.findMany({
      where: { examId: exam.id },
      orderBy: { sequenceNo: 'asc' },
    });

    return {
      examId: exam.id,
      questions: createdQuestions.map((q) => ({
        id: q.id,
        sequenceNo: q.sequenceNo,
        topicId: q.topicId,
        questionText: q.questionText,
        options: q.options,
        difficulty: q.difficulty,
      })),
    };
  }

  async submitAnswer(userId: string, examId: string, dto: SubmitAnswerDto) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, userId, status: 'IN_PROGRESS' },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found or already completed');
    }

    const question = await this.prisma.examQuestion.findFirst({
      where: { id: dto.questionId, examId },
    });

    if (!question) {
      throw new NotFoundException('Question not found in this exam');
    }

    const options = question.options;
    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options) ||
      !Object.prototype.hasOwnProperty.call(options, dto.selectedOption)
    ) {
      throw new BadRequestException('Selected answer is not one of the available options');
    }

    const isCorrect = dto.selectedOption === question.correctOption;

    await this.prisma.examAnswer.upsert({
      where: { examQuestionId: question.id },
      update: {
        selectedOption: dto.selectedOption,
        isCorrect,
        timeTakenSec: dto.timeTakenSec,
        answeredAt: new Date(),
      },
      create: {
          examQuestionId: question.id,
          selectedOption: dto.selectedOption,
          isCorrect,
          timeTakenSec: dto.timeTakenSec,
      },
    });

    return { success: true }; // Do not reveal correct answer
  }

  async completeExam(userId: string, examId: string) {
    return this.prisma.$transaction(async (tx) => {
      const exam = await tx.exam.findFirst({
        where: { id: examId, userId },
        include: {
          questions: {
            include: {
              answer: true,
              topic: { select: { name: true } },
            },
          },
        },
      });

      if (!exam) throw new NotFoundException('Exam not found');
      if (exam.status !== ExamStatus.IN_PROGRESS) {
        return {
          examId: exam.id,
          examType: exam.examType,
          status: exam.status,
          overallScore: exam.overallScore,
          level: exam.level,
          resultBreakdown: exam.resultBreakdown,
          completedAt: exam.completedAt,
        };
      }

      const total = exam.questions.length;
      const answered = exam.questions.filter((question) => question.answer);
      const correct = answered.filter((question) => question.answer!.isCorrect).length;
      const overallScore = total > 0 ? (correct / total) * 100 : 0;

      let resultBreakdown: Prisma.InputJsonValue = {};
      let status: ExamStatus = ExamStatus.COMPLETED;
      let level: MasteryLevel | null = exam.examType === 'QUICK_CHECK' || exam.examType === 'FINAL_GOAL'
        ? null
        : MasteryLevel.BEGINNER;

      if (exam.examType === 'DIAGNOSTIC') {
        const topicScores: Record<string, { correct: number; total: number }> = {};
        for (const question of exam.questions) {
          topicScores[question.topicId] ??= { correct: 0, total: 0 };
          topicScores[question.topicId].total += 1;
          if (question.answer?.isCorrect) topicScores[question.topicId].correct += 1;
        }

        resultBreakdown = Object.entries(topicScores).map(([topicId, scores]) => ({
          topicId,
          score: (scores.correct / scores.total) * 100,
        }));

        if (overallScore >= 71) level = MasteryLevel.ADVANCED;
        else if (overallScore >= 40) level = MasteryLevel.INTERMEDIATE;
      } else if (exam.examType === 'QUICK_CHECK') {
        status = ExamStatus.COMPLETED;
        resultBreakdown = { correct, total };
      } else {
        status = overallScore >= (exam.passingThresholdPct ?? 80)
          ? ExamStatus.PASSED
          : ExamStatus.FAILED;
        const weakAreas = [
          ...new Set(
            exam.questions
              .filter((question) => !question.answer?.isCorrect)
              .map((question) => question.topic.name),
          ),
        ];
        resultBreakdown = { weakAreas };
      }

      const updatedCount = await tx.exam.updateMany({
        where: { id: examId, userId, status: ExamStatus.IN_PROGRESS },
        data: {
          status,
          overallScore,
          level,
          resultBreakdown,
          completedAt: new Date(),
          ...(status === ExamStatus.FAILED ? { attemptNumber: { increment: 1 } } : {}),
        },
      });

      if (updatedCount.count === 0) {
        const latestExam = await tx.exam.findFirstOrThrow({ where: { id: examId, userId } });
        return {
          examId: latestExam.id,
          examType: latestExam.examType,
          status: latestExam.status,
          overallScore: latestExam.overallScore,
          level: latestExam.level,
          resultBreakdown: latestExam.resultBreakdown,
          completedAt: latestExam.completedAt,
        };
      }

      if (exam.examType === 'DIAGNOSTIC') {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'DIAGNOSTIC_COMPLETED',
            metadata: { examId, overallScore },
          },
        });
        if (exam.targetRoleId) {
          await tx.goalEnrollment.updateMany({
            where: {
              userId,
              targetRoleId: exam.targetRoleId,
              status: 'ASSESSMENT_PENDING',
            },
            data: { status: 'PLANNING' },
          });
        }
      } else if (exam.examType === 'QUICK_CHECK') {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'QUICK_CHECK_COMPLETED',
            topicId: exam.topicId,
            metadata: { examId, overallScore },
          },
        });
        await this.completeQuickCheckTask(userId, exam.topicId, examId, overallScore, tx);
      } else if (exam.examType === 'FINAL_GOAL' && status === ExamStatus.PASSED) {
        await this.completeGoal(userId, exam.targetRoleId, examId, overallScore, tx);
      } else if (exam.examType === 'TOPIC_MASTERY') {
        if (status === ExamStatus.PASSED && exam.topicId) {
          const roadmapTopic = await tx.roadmapTopic.findFirst({
            where: {
              roadmap: { userId, status: 'ACTIVE' },
              topicId: exam.topicId,
            },
          });

          if (roadmapTopic) {
            await tx.roadmapTopic.update({
              where: { id: roadmapTopic.id },
              data: { status: 'MASTERED', masteredAt: new Date() },
            });
            await this.unlockNextTopics(roadmapTopic.roadmapId, exam.topicId, tx);
          }
        }

        await tx.activityEvent.create({
          data: {
            userId,
            eventType: status === ExamStatus.PASSED
              ? 'TOPIC_MASTERY_PASSED'
              : 'TOPIC_MASTERY_FAILED',
            topicId: exam.topicId,
            metadata: { examId, overallScore },
          },
        });
      }

      const updatedExam = await tx.exam.findFirstOrThrow({ where: { id: examId, userId } });

      return {
        examId: updatedExam.id,
        examType: updatedExam.examType,
        status: updatedExam.status,
        overallScore: updatedExam.overallScore,
        level: updatedExam.level,
        resultBreakdown: updatedExam.resultBreakdown,
        completedAt: updatedExam.completedAt,
      };
    });
  }

  async getExamResult(userId: string, examId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, userId },
      include: {
        targetRole: true,
        topic: true,
      },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found');
    }

    let topicBreakdown = null;
    if (exam.examType === 'DIAGNOSTIC' && exam.resultBreakdown) {
      const breakdown = exam.resultBreakdown as any[];
      const topics = await this.prisma.topic.findMany({
        where: { id: { in: breakdown.map(b => b.topicId) } },
        include: { domain: true }
      });
      topicBreakdown = breakdown.map(b => {
        const t = topics.find(t => t.id === b.topicId);
        return {
          topicId: b.topicId,
          topicName: t?.name,
          domain: t?.domain?.name,
          score: b.score,
        };
      });
    }

    return {
      examId: exam.id,
      examType: exam.examType,
      status: exam.status,
      overallScore: exam.overallScore,
      level: exam.level,
      resultBreakdown: exam.resultBreakdown,
      completedAt: exam.completedAt,
      ...(topicBreakdown && { topicBreakdown }),
      ...(exam.examType === 'TOPIC_MASTERY' && {
        passed: exam.status === 'PASSED',
        threshold: exam.passingThresholdPct,
        weakAreas: (exam.resultBreakdown as any)?.weakAreas || [],
      }),
    };
  }

  async startMastery(userId: string, dto: StartMasteryDto) {
    const roadmapTopic = await this.prisma.roadmapTopic.findFirst({
      where: {
        topicId: dto.topicId,
        roadmap: { userId, status: 'ACTIVE' },
      },
      include: { topic: true, roadmap: true },
    });

    if (!roadmapTopic) {
      throw new NotFoundException('Roadmap topic not found or not in active roadmap');
    }

    if (roadmapTopic.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Can only start mastery exam for IN_PROGRESS topics');
    }

    const taskCount = await this.prisma.learningTask.count({ where: { topicId: roadmapTopic.topicId } });
    const completedTaskCount = await this.prisma.dailyPlanTask.count({
      where: {
        dailyPlan: { userId },
        learningTask: { topicId: roadmapTopic.topicId },
        status: 'COMPLETED',
      },
    });
    if (taskCount === 0 || completedTaskCount < taskCount) {
      throw new BadRequestException('Complete all scheduled learning and practice tasks before mastery assessment');
    }

    const latestFailedExam = await this.prisma.exam.findFirst({
      where: {
        userId,
        topicId: roadmapTopic.topicId,
        examType: 'TOPIC_MASTERY',
        status: 'FAILED',
      },
      orderBy: { completedAt: 'desc' },
      select: { id: true },
    });
    if (latestFailedExam) {
      const remediationPlan = await this.prisma.remediationPlan.findUnique({
        where: { examId: latestFailedExam.id },
        select: { status: true },
      });
      if (remediationPlan?.status !== 'COMPLETED') {
        throw new BadRequestException('Complete the targeted remediation plan before retrying mastery');
      }
    }

    const existingIncomplete = await this.prisma.exam.findFirst({
      where: {
        userId,
        topicId: roadmapTopic.topicId,
        examType: 'TOPIC_MASTERY',
        status: 'IN_PROGRESS',
      },
    });

    if (existingIncomplete) {
      throw new BadRequestException('An in-progress mastery exam already exists for this topic');
    }

    const failedAttempts = await this.prisma.exam.count({
      where: {
        userId,
        topicId: roadmapTopic.topicId,
        examType: 'TOPIC_MASTERY',
        status: 'FAILED',
      },
    });

    let selected = await this.curatedQuestions([roadmapTopic.topicId], 10, 4);
    if (selected.length < 10) {
      try {
        selected = await this.generateAiQuestions(
          roadmapTopic.topic.name,
          [{ id: roadmapTopic.topic.id, name: roadmapTopic.topic.name }],
          10,
        );
      } catch (error) {
        this.logger.error('AI mastery generation failed', error instanceof Error ? error.stack : String(error));
      }
    }
    if (selected.length < 10) {
      throw new BadRequestException('Ten reviewed mastery questions are not available for this topic');
    }

    const exam = await this.prisma.exam.create({
      data: {
        userId,
        targetRoleId: roadmapTopic.roadmap.targetRoleId,
        topicId: roadmapTopic.topicId,
        examType: 'TOPIC_MASTERY',
        status: 'IN_PROGRESS',
        level: 'BEGINNER',
        passingThresholdPct: roadmapTopic.topic.masteryThresholdPct,
        attemptNumber: failedAttempts + 1,
      },
    });

    const examQuestionsData = selected.map((q, i) => ({
      examId: exam.id,
      sequenceNo: i + 1,
      topicId: q.topicId,
      difficulty: q.difficulty,
      questionText: q.questionText,
      options: q.options,
      correctOption: q.correctOption,
      aiRawResponse: {},
    }));

    await this.prisma.examQuestion.createMany({
      data: examQuestionsData,
    });

    const createdQuestions = await this.prisma.examQuestion.findMany({
      where: { examId: exam.id },
      orderBy: { sequenceNo: 'asc' },
    });

    return {
      examId: exam.id,
      questions: createdQuestions.map((q) => ({
        id: q.id,
        sequenceNo: q.sequenceNo,
        topicId: q.topicId,
        questionText: q.questionText,
        options: q.options,
        difficulty: q.difficulty,
      })),
    };
  }

  async startQuickCheck(userId: string, dto: StartQuickCheckDto) {
    const roadmapTopic = await this.prisma.roadmapTopic.findFirst({
      where: {
        topicId: dto.topicId,
        roadmap: { userId, status: 'ACTIVE' },
      },
      include: { topic: true, roadmap: true },
    });
    if (!roadmapTopic) {
      throw new NotFoundException('Topic not found in your active roadmap');
    }
    if (roadmapTopic.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Quick checks are available only for an in-progress topic');
    }

    const existing = await this.prisma.exam.findFirst({
      where: {
        userId,
        topicId: dto.topicId,
        examType: 'QUICK_CHECK',
        status: 'IN_PROGRESS',
      },
    });
    if (existing) {
      const questions = await this.prisma.examQuestion.findMany({
        where: { examId: existing.id },
        orderBy: { sequenceNo: 'asc' },
      });
      return {
        examId: existing.id,
        questions: questions.map((question) => ({
          id: question.id,
          sequenceNo: question.sequenceNo,
          topicId: question.topicId,
          difficulty: question.difficulty,
          questionText: question.questionText,
          options: question.options,
        })),
      };
    }

    let selected = await this.curatedQuestions([dto.topicId], 5, 3);
    if (selected.length < 5) {
      try {
        selected = await this.generateAiQuestions(
          roadmapTopic.topic.name,
          [{ id: roadmapTopic.topic.id, name: roadmapTopic.topic.name }],
          5,
        );
      } catch (error) {
        this.logger.error('AI quick-check generation failed', error instanceof Error ? error.stack : String(error));
      }
    }
    if (selected.length < 5) {
      throw new BadRequestException('Five reviewed quick-check questions are not available for this topic');
    }

    const exam = await this.prisma.exam.create({
      data: {
        userId,
        targetRoleId: roadmapTopic.roadmap.targetRoleId,
        topicId: dto.topicId,
        examType: 'QUICK_CHECK',
        status: 'IN_PROGRESS',
      },
    });
    await this.prisma.examQuestion.createMany({
      data: selected.map((question, index) => ({
        examId: exam.id,
        sequenceNo: index + 1,
        topicId: question.topicId,
        difficulty: question.difficulty,
        questionText: question.questionText,
        options: question.options,
        correctOption: question.correctOption,
        aiRawResponse: question.aiRawResponse ?? {},
      })),
    });
    const questions = await this.prisma.examQuestion.findMany({
      where: { examId: exam.id },
      orderBy: { sequenceNo: 'asc' },
    });

    return {
      examId: exam.id,
      questions: questions.map((question) => ({
        id: question.id,
        sequenceNo: question.sequenceNo,
        topicId: question.topicId,
        difficulty: question.difficulty,
        questionText: question.questionText,
        options: question.options,
      })),
    };
  }

  async startFinalAssessment(userId: string) {
    const roadmap = await this.prisma.roadmap.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: {
        topics: { select: { topicId: true, status: true } },
        targetRole: { select: { id: true, finalAssessmentThresholdPct: true } },
      },
    });
    if (!roadmap) {
      throw new NotFoundException('No active goal roadmap found');
    }
    const enrollment = await this.prisma.goalEnrollment.findUnique({
      where: {
        userId_targetRoleId: {
          userId,
          targetRoleId: roadmap.targetRoleId,
        },
      },
      select: { status: true },
    });
    if (enrollment?.status !== 'ACTIVE') {
      throw new BadRequestException('An active enrollment is required for the final assessment');
    }
    if (roadmap.topics.length === 0 || roadmap.topics.some((topic) => topic.status !== 'MASTERED')) {
      throw new BadRequestException('Master all required learning topics before the final assessment');
    }

    const [coreTopics, requiredProjects] = await Promise.all([
      this.prisma.roleTopicMap.findMany({
        where: { targetRoleId: roadmap.targetRoleId, importance: 'CORE' },
        select: { topicId: true },
      }),
      this.prisma.project.findMany({
        where: { targetRoleId: roadmap.targetRoleId },
        select: {
          id: true,
          title: true,
          submissions: {
            where: { userId },
            orderBy: { submittedAt: 'desc' },
            take: 1,
            select: { status: true },
          },
        },
      }),
    ]);
    if (coreTopics.length === 0) {
      throw new BadRequestException('This goal has no required core topics');
    }
    if (
      requiredProjects.length === 0
      || requiredProjects.some((project) => project.submissions[0]?.status !== 'APPROVED')
    ) {
      throw new BadRequestException('Complete and pass every required project before the final assessment');
    }

    const existing = await this.prisma.exam.findFirst({
      where: {
        userId,
        targetRoleId: roadmap.targetRoleId,
        examType: 'FINAL_GOAL',
        status: 'IN_PROGRESS',
      },
    });
    if (existing) {
      const questions = await this.prisma.examQuestion.findMany({
        where: { examId: existing.id },
        orderBy: { sequenceNo: 'asc' },
      });
      return {
        examId: existing.id,
        questions: questions.map((question) => ({
          id: question.id,
          sequenceNo: question.sequenceNo,
          topicId: question.topicId,
          difficulty: question.difficulty,
          questionText: question.questionText,
          options: question.options,
        })),
      };
    }

    let selected = await this.curatedQuestions(
      coreTopics.map((topic) => topic.topicId),
      20,
      4,
    );
    if (selected.length < 20) {
      try {
        selected = await this.generateAiQuestions(
          roadmap.targetRole.id,
          coreTopics.map((topic) => ({ id: topic.topicId, name: topic.topicId })),
          20,
        );
      } catch (error) {
        this.logger.error('AI final-assessment generation failed', error instanceof Error ? error.stack : String(error));
      }
    }
    if (selected.length < 20) {
      throw new BadRequestException('Twenty reviewed final-assessment questions are not available for this goal');
    }

    const exam = await this.prisma.$transaction(async (tx) => {
      const createdExam = await tx.exam.create({
        data: {
          userId,
          targetRoleId: roadmap.targetRoleId,
          examType: 'FINAL_GOAL',
          status: 'IN_PROGRESS',
          passingThresholdPct: roadmap.targetRole.finalAssessmentThresholdPct,
        },
      });
      await tx.examQuestion.createMany({
        data: selected.map((question, index) => ({
          examId: createdExam.id,
          sequenceNo: index + 1,
          topicId: question.topicId,
          difficulty: question.difficulty,
          questionText: question.questionText,
          options: question.options,
          correctOption: question.correctOption,
          aiRawResponse: {},
        })),
      });
      return tx.examQuestion.findMany({
        where: { examId: createdExam.id },
        orderBy: { sequenceNo: 'asc' },
      }).then((questions) => ({ exam: createdExam, questions }));
    });

    return {
      examId: exam.exam.id,
      questions: exam.questions.map((question) => ({
        id: question.id,
        sequenceNo: question.sequenceNo,
        topicId: question.topicId,
        difficulty: question.difficulty,
        questionText: question.questionText,
        options: question.options,
      })),
    };
  }

  async getHistory(userId: string) {
    return this.prisma.exam.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      include: {
        targetRole: true,
        topic: true,
      }
    });
  }

  private async completeQuickCheckTask(
    userId: string,
    topicId: string | null,
    examId: string,
    score: number,
    tx: Prisma.TransactionClient,
  ) {
    if (!topicId) return;

    const task = await tx.learningTask.findFirst({
      where: { topicId, type: 'QUIZ_CHECK' },
      orderBy: { sequenceOrder: 'asc' },
    });
    if (!task) return;

    const scheduledTasks = await tx.dailyPlanTask.findMany({
      where: {
        dailyPlan: { userId },
        learningTaskId: task.id,
        status: 'PENDING',
      },
      select: { id: true, dailyPlanId: true },
    });
    if (scheduledTasks.length === 0) return;

    const updated = await tx.dailyPlanTask.updateMany({
      where: {
        id: { in: scheduledTasks.map((scheduledTask) => scheduledTask.id) },
        status: 'PENDING',
      },
      data: { status: 'COMPLETED', score, completedAt: new Date() },
    });
    if (updated.count === 0) return;

    await tx.profile.update({
      where: { userId },
      data: { totalLearningMinutes: { increment: task.estimatedMinutes } },
    });
    await tx.activityEvent.create({
      data: {
        userId,
        eventType: 'DAILY_PLAN_TASK_COMPLETED',
        topicId,
        metadata: {
          taskId: task.id,
          examId,
          score,
          verified: true,
        },
      },
    });

    for (const dailyPlanId of new Set(
      scheduledTasks.map((scheduledTask) => scheduledTask.dailyPlanId),
    )) {
      const pendingTasks = await tx.dailyPlanTask.count({
        where: { dailyPlanId, status: 'PENDING' },
      });
      await tx.dailyPlan.update({
        where: { id: dailyPlanId },
        data: { status: pendingTasks === 0 ? 'COMPLETED' : 'PARTIAL' },
      });
    }
  }

  private async completeGoal(
    userId: string,
    targetRoleId: string | null,
    examId: string,
    score: number,
    tx: Prisma.TransactionClient,
  ) {
    if (!targetRoleId) {
      throw new BadRequestException('Final assessment is not linked to a goal');
    }

    const roadmap = await tx.roadmap.findFirst({
      where: { userId, targetRoleId, status: 'ACTIVE' },
      include: { topics: { select: { status: true } } },
    });
    if (!roadmap || roadmap.topics.length === 0 || roadmap.topics.some((topic) => topic.status !== 'MASTERED')) {
      throw new BadRequestException('All required topics must remain mastered to complete this goal');
    }

    const requiredProjects = await tx.project.findMany({
      where: { targetRoleId },
      select: {
        submissions: {
          where: { userId },
          orderBy: { submittedAt: 'desc' },
          take: 1,
          select: { status: true },
        },
      },
    });
    if (
      requiredProjects.length === 0
      || requiredProjects.some((project) => project.submissions[0]?.status !== 'APPROVED')
    ) {
      throw new BadRequestException('Every required project must be approved to complete this goal');
    }

    const enrollment = await tx.goalEnrollment.updateMany({
      where: { userId, targetRoleId, status: 'ACTIVE' },
      data: { status: 'MASTERED', completedAt: new Date() },
    });
    if (enrollment.count === 0) {
      throw new BadRequestException('No active enrollment exists for this goal');
    }
    await tx.activityEvent.create({
      data: {
        userId,
        eventType: 'GOAL_MASTERED',
        metadata: { examId, targetRoleId, score },
      },
    });

    const role = await tx.targetRole.findUnique({
      where: { id: targetRoleId },
      select: { slug: true },
    });
    if (!role) {
      throw new BadRequestException('Goal no longer exists');
    }
    const criteriaType = `GOAL_MASTERY_${role.slug.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;
    const badge = await tx.badge.findFirst({ where: { criteriaType } });
    if (badge) {
      const awarded = await tx.userBadge.createMany({
        data: [{ userId, badgeId: badge.id }],
        skipDuplicates: true,
      });
      if (awarded.count > 0) {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'BADGE_EARNED',
            metadata: { badgeId: badge.id, targetRoleId },
          },
        });
      }
    }
  }

  private async unlockNextTopics(
    roadmapId: string,
    masteredTopicId: string,
    prisma: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    // Find dependencies where prerequisite is this mastered topic
    const edges = await prisma.topicDependency.findMany({
      where: { prerequisiteTopicId: masteredTopicId },
    });

    if (edges.length === 0) return;

    const candidateTopicIds = edges.map((e) => e.topicId);

    const candidateRoadmapTopics = await prisma.roadmapTopic.findMany({
      where: {
        roadmapId,
        topicId: { in: candidateTopicIds },
        status: 'LOCKED',
      },
    });

    for (const rt of candidateRoadmapTopics) {
      // Check if ALL prerequisites for rt.topicId are MASTERED in this roadmap
      const allPrereqs = await prisma.topicDependency.findMany({
        where: { topicId: rt.topicId },
      });

      let allMastered = true;
      for (const prereq of allPrereqs) {
        const prereqStatus = await prisma.roadmapTopic.findFirst({
          where: { roadmapId, topicId: prereq.prerequisiteTopicId },
        });
        if (!prereqStatus || prereqStatus.status !== 'MASTERED') {
          allMastered = false;
          break;
        }
      }

      if (allMastered) {
        await prisma.roadmapTopic.update({
          where: { id: rt.id },
          data: { status: 'IN_PROGRESS', unlockedAt: new Date() },
        });
      }
    }
  }
}
