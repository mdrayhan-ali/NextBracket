import { Controller } from '@nestjs/common';
import { AiUsageService } from './ai-usage.service.js';

@Controller('v1/ai-usage')
export class AiUsageController {
  constructor(private readonly aiUsageService: AiUsageService) {}

  // TODO: endpoints as specified in the API design
  // (see /projects decisions.md -> API Design section)
}
