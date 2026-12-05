import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  private readonly expiresIn: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.expiresIn = Number(
      this.configService.get<string>('JWT_EXPIRES_IN', '3600'),
    );
  }

  async login(loginDto: LoginDto) {
    const employee = await this.prisma.employee.findUnique({
      where: { email: loginDto.email },
      select: {
        id: true,
        employeeNumber: true,
        fullName: true,
        email: true,
        passwordHash: true,
        isActive: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!employee) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      employee.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!employee.isActive) {
      throw new ForbiddenException('Account is inactive.');
    }

    await this.prisma.employee.update({
      where: { id: employee.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.jwtService.signAsync({
      sub: employee.id,
      email: employee.email,
      role: employee.role.name,
    });

    return {
      data: {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: this.expiresIn,
        employee: {
          id: employee.id,
          employee_number: employee.employeeNumber,
          full_name: employee.fullName,
          email: employee.email,
          role: employee.role,
          department: employee.department,
        },
      },
    };
  }

  async getMe(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        employeeNumber: true,
        fullName: true,
        email: true,
        phone: true,
        hireDate: true,
        employmentStatus: true,
        isActive: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!employee) {
      throw new UnauthorizedException('Invalid access token.');
    }

    return {
      data: {
        id: employee.id,
        employee_number: employee.employeeNumber,
        full_name: employee.fullName,
        email: employee.email,
        phone: employee.phone,
        hire_date: employee.hireDate.toISOString().slice(0, 10),
        employment_status: employee.employmentStatus,
        is_active: employee.isActive,
        role: employee.role,
        department: employee.department,
      },
    };
  }

  async changePassword(
    employeeId: string,
    changePasswordDto: ChangePasswordDto,
  ): Promise<void> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        passwordHash: true,
      },
    });

    if (!employee) {
      throw new UnauthorizedException('Invalid access token.');
    }

    const isCurrentValid = await bcrypt.compare(
      changePasswordDto.current_password,
      employee.passwordHash,
    );

    if (!isCurrentValid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const newPasswordHash = await bcrypt.hash(
      changePasswordDto.new_password,
      10,
    );

    await this.prisma.employee.update({
      where: { id: employee.id },
      data: { passwordHash: newPasswordHash },
    });
  }
}
