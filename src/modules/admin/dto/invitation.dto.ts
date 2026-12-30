import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class CreateAdminInvitationDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsUUID()
  roleId!: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  categoryScopes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  cityScopes?: string[];

  @IsOptional()
  @IsInt()
  @IsIn([24, 48, 72, 168])
  validityHours?: number;

  @IsOptional()
  @IsString()
  personalMessage?: string;
}

export class RevokeAdminInvitationDto {
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class ResendAdminInvitationDto {
  @IsOptional()
  @IsInt()
  @IsIn([24, 48, 72, 168])
  validityHours?: number;
}

