import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';

export class CreateDepartmentDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[A-Z0-9_]{2,30}$/, {
    message: 'Department code must be 2-30 uppercase letters, numbers, or underscores',
  })
  code!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsUUID()
  managerId?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedModules?: string[];

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: 'ACTIVE' | 'INACTIVE';
}

export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9_]{2,30}$/, {
    message: 'Department code must be 2-30 uppercase letters, numbers, or underscores',
  })
  code?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  status?: 'ACTIVE' | 'INACTIVE';

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedModules?: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

export class AssignDepartmentManagerDto {
  @IsOptional()
  @IsUUID()
  managerId?: string | null;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class AddDepartmentMemberDto {
  @IsUUID()
  adminId!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class TransferDepartmentMemberDto {
  @IsUUID()
  targetDepartmentId!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateDepartmentMemberRoleDto {
  @IsString()
  @IsNotEmpty()
  roleCode!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateDepartmentModulesDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedModules!: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

