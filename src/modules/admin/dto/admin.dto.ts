import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';

export class AdminLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  mfaCode?: string;
}

export class AcceptAdminInviteDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  @IsString()
  @MinLength(10)
  password!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;
}

export class VerifyMfaDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'MFA code must be a 6-digit number' })
  code!: string;
}

export class InviteAdminDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @IsNotEmpty()
  roleCode!: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryScopes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cityScopes?: string[];
}

export class UpdateAdminRoleDto {
  @IsString()
  @IsNotEmpty()
  roleCode!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateAdminScopesDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  categoryScopes!: string[];

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  cityScopes!: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

export class AdminReasonDto {
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class CreateAdminRoleDto {
  @IsString()
  @Matches(/^[A-Z0-9_]{3,40}$/, {
    message: 'Role code must be uppercase letters, numbers, or underscores (3-40 chars)',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionKeys?: string[];
}

export class AssignRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissionKeys!: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateAdminProfileDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}

export class ChangeAdminPasswordDto {
  @IsString()
  @MinLength(8)
  currentPassword!: string;

  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class MfaActionWithPasswordDto {
  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;
}

