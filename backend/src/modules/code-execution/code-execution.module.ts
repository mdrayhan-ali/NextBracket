import { Module } from '@nestjs/common';
import { CodeExecutionService } from './code-execution.service.js';
import { CodeExecutionController } from './code-execution.controller.js';

@Module({
  controllers: [CodeExecutionController],
  providers: [CodeExecutionService],
})
export class CodeExecutionModule {}
