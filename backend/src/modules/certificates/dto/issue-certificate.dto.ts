import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class IssueCertificateDto {
  @IsUUID()
  @IsNotEmpty()
  targetRoleId: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  fatherName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  motherName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  institution?: string;
}
