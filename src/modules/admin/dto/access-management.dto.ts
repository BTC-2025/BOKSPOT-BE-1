import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateEmployeeAccessDto {
  @IsIn(['ALL', 'SELECTED', 'NONE'])
  cityMode!: 'ALL' | 'SELECTED' | 'NONE';

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  cities!: string[];

  @IsIn(['ALL', 'SELECTED', 'NONE'])
  categoryMode!: 'ALL' | 'SELECTED' | 'NONE';

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  categories!: string[];

  @IsIn(['ALL', 'SELECTED', 'NONE'])
  businessMode!: 'ALL' | 'SELECTED' | 'NONE';

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  businessIds!: string[];

  @IsIn(['NO_EXPIRY', 'TEMPORARY', 'CUSTOM'])
  validityType!: 'NO_EXPIRY' | 'TEMPORARY' | 'CUSTOM';

  @IsOptional()
  @IsDateString()
  validFrom?: string | null;

  @IsOptional()
  @IsDateString()
  validUntil?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class ExtendAccessDto {
  @IsDateString()
  validUntil!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class RevokeAccessDto {
  @IsString()
  @MinLength(3)
  reason!: string;
}

