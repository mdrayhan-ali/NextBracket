import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class AiUsageService {
  constructor(private readonly prisma: PrismaService) {}

  // TODO: business logic for ai-usage
}
