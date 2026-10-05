import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { TargetRoleService } from './target-role.service.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { SelectGoalDto } from './dto/select-goal.dto.js';

@Controller('v1/target-role')
export class TargetRoleController {
  constructor(private readonly targetRoleService: TargetRoleService) {}

  @Public()
  @Get()
  async listRoles() {
    return this.targetRoleService.listRoles();
  }

  @Public()
  @Get(':slug')
  async getRoleDetail(@Param('slug') slug: string) {
    return this.targetRoleService.getRoleBySlug(slug);
  }
}

/**
 * Goal terminology is the public product API. TargetRole remains the
 * underlying Prisma model while the curriculum is migrated incrementally.
 */
@Controller('v1/goals')
export class GoalsController {
  constructor(private readonly targetRoleService: TargetRoleService) {}

  @Public()
  @Get()
  listGoals() {
    return this.targetRoleService.listRoles();
  }

  @Public()
  @Get(':goalId')
  getGoal(@Param('goalId') goalId: string) {
    return this.targetRoleService.getRoleById(goalId);
  }

  @Post('select')
  selectGoal(@CurrentUser('id') userId: string, @Body() dto: SelectGoalDto) {
    return this.targetRoleService.selectRole(userId, dto.goalId);
  }
}
