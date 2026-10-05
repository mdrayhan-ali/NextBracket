import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@Controller('v1/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  async getDashboardData(@CurrentUser() user: any) {
    return this.dashboardService.getDashboardData(user.id);
  }
}
