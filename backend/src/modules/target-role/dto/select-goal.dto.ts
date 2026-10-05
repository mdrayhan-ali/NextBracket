import { IsUUID } from 'class-validator';

export class SelectGoalDto {
  @IsUUID()
  goalId!: string;
}
