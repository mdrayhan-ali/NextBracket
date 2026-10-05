import { IsUUID } from 'class-validator';

export class StartMasteryDto {
  @IsUUID() topicId: string;
}
