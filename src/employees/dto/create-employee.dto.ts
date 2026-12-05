import {
  IsDateString,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  employee_number: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  full_name: string;

  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsInt()
  @Min(1)
  department_id: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  role_id?: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'hire_date must be in YYYY-MM-DD format',
  })
  @IsDateString()
  hire_date: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  employment_status: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  initial_password: string;
}
