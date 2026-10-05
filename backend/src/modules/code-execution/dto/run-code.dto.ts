import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RunCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  language: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10_000)
  code: string;
}
