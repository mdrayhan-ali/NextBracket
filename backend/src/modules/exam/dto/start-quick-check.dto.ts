import { IsUUID } from 'class-validator';

export class StartQuickCheckDto {
  @IsUUID()
  topicId: string;
}
