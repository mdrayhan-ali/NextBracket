import { Module } from '@nestjs/common';
import { TimeCommitmentService } from './time-commitment.service.js';
import { TimeCommitmentController } from './time-commitment.controller.js';

@Module({
  controllers: [TimeCommitmentController],
  providers: [TimeCommitmentService],
  exports: [TimeCommitmentService],
})
export class TimeCommitmentModule {}
