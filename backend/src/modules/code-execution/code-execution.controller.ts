import { Controller, Post, Body } from '@nestjs/common';
import { CodeExecutionService } from './code-execution.service.js';
import { RunCodeDto } from './dto/run-code.dto.js';

@Controller('v1/code-execution')
export class CodeExecutionController {
  constructor(private readonly codeExecutionService: CodeExecutionService) {}

  @Post('run')
  runCode(@Body() dto: RunCodeDto) {
    return this.codeExecutionService.runCode(dto);
  }
}
