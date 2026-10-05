import { IsInt, Min, Max, IsOptional, IsDateString, IsUUID } from 'class-validator';

export class GenerateRoadmapDto {
  @IsUUID() targetRoleId: string;
  @IsInt() @Min(15) @Max(480) minutesPerDay: number;
  @IsInt() @Min(1) @Max(7) daysPerWeek: number;
  @IsOptional() @IsDateString() targetDeadline?: string;
  @IsOptional() @IsUUID() examId?: string;
}
