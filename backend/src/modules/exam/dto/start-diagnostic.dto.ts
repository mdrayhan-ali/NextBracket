import { IsUUID } from 'class-validator';

export class StartDiagnosticDto {
  @IsUUID()
  targetRoleId: string;
}
