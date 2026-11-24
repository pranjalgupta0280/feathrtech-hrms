import { IsString, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { CompanyStatus } from '../entities/company.entity';

export class CreateCompanyDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsOptional()
    email: string;

    @IsString()
    @IsOptional()
    contactNumber?: string;

    @IsString()
    @IsOptional()
    industry?: string;

    @IsString()
    @IsOptional()
    companySize?: string;

    @IsEnum(CompanyStatus)
    @IsOptional()
    status?: CompanyStatus;

    // Initial Super Admin
    @IsString()
    @IsNotEmpty()
    superAdminFullName: string;

    @IsString()
    @IsNotEmpty()
    superAdminEmail: string;

    @IsString()
    @IsOptional()
    superAdminPassword?: string;

    @IsString()
    @IsOptional()
    employeeCode?: string;

    @IsString()
    @IsOptional()
    designation?: string;
}
