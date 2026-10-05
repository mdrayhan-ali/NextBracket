import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { ExamService } from './exam.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { StartDiagnosticDto } from './dto/start-diagnostic.dto.js';
import { SubmitAnswerDto } from './dto/submit-answer.dto.js';
import { StartMasteryDto } from './dto/start-mastery.dto.js';
import { StartQuickCheckDto } from './dto/start-quick-check.dto.js';

@Controller('v1/exam')
export class ExamController {
  constructor(private readonly examService: ExamService) {}

  @Post('diagnostic/start')
  async startDiagnostic(@CurrentUser() user: any, @Body() dto: StartDiagnosticDto) {
    return this.examService.startDiagnostic(user.id, dto);
  }

  @Post(':examId/answer')
  async submitAnswer(
    @CurrentUser() user: any,
    @Param('examId') examId: string,
    @Body() dto: SubmitAnswerDto
  ) {
    return this.examService.submitAnswer(user.id, examId, dto);
  }

  @Post(':examId/complete')
  async completeExam(@CurrentUser() user: any, @Param('examId') examId: string) {
    return this.examService.completeExam(user.id, examId);
  }

  @Get(':examId/result')
  async getExamResult(@CurrentUser() user: any, @Param('examId') examId: string) {
    return this.examService.getExamResult(user.id, examId);
  }

  @Post('mastery/start')
  async startMastery(@CurrentUser() user: any, @Body() dto: StartMasteryDto) {
    return this.examService.startMastery(user.id, dto);
  }

  @Post('quick-check/start')
  async startQuickCheck(@CurrentUser() user: any, @Body() dto: StartQuickCheckDto) {
    return this.examService.startQuickCheck(user.id, dto);
  }

  @Post('final/start')
  async startFinalAssessment(@CurrentUser() user: any) {
    return this.examService.startFinalAssessment(user.id);
  }

  @Get('history')
  async getHistory(@CurrentUser() user: any) {
    return this.examService.getHistory(user.id);
  }
}
