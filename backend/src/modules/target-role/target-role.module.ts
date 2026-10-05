import { Module } from '@nestjs/common';
import { GoalsController, TargetRoleController } from './target-role.controller.js';
import { TargetRoleService } from './target-role.service.js';

/**
 * Read-only catalog of seeded target roles.
 */
@Module({
  controllers: [TargetRoleController, GoalsController],
  providers: [TargetRoleService],
  exports: [TargetRoleService],
})
export class TargetRoleModule {}
