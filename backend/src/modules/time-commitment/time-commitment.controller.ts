import { Controller, Post, Body } from '@nestjs/common';
import { TimeCommitmentService } from './time-commitment.service.js';
import { CalculateDurationDto } from './dto/calculate-duration.dto.js';
import { Public } from '../../common/decorators/public.decorator.js';

@Controller('v1/time-commitment')
export class TimeCommitmentController {
  constructor(private readonly timeCommitmentService: TimeCommitmentService) {}

  @Public()
  @Post('calculate')
  calculate(@Body() dto: CalculateDurationDto) {
    return this.timeCommitmentService.calculateDuration(dto);
  }

  @Public()
  @Post('feasibility')
  feasibility(@Body() dto: CalculateDurationDto) {
    return this.timeCommitmentService.calculateDuration(dto);
  }
}
