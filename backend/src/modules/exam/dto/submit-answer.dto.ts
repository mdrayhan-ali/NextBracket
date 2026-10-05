import { IsIn, IsInt, IsString, IsUUID, Max, Min } from 'class-validator';

export class SubmitAnswerDto {
  @IsUUID() questionId: string;
  @IsString() @IsIn(['A', 'B', 'C', 'D']) selectedOption: string;
  @IsInt() @Min(0) @Max(3600) timeTakenSec: number;
}
