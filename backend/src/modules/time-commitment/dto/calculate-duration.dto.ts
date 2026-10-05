import { IsInt, Min, Max, IsNumber, IsOptional, IsDateString } from 'class-validator';

export class CalculateDurationDto {
  @IsInt() @Min(15) @Max(480) minutesPerDay: number;
  @IsInt() @Min(1) @Max(7) daysPerWeek: number;
  @IsNumber() @Min(0) remainingHours: number;
  @IsOptional() @IsDateString() targetDeadline?: string;
}
