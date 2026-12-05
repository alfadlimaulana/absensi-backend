import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { QueryEmployeesDto } from './dto/query-employees.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createEmployeeDto: CreateEmployeeDto) {
    const [department, role] = await Promise.all([
      this.prisma.department.findUnique({
        where: { id: createEmployeeDto.department_id },
        select: { id: true },
      }),
      createEmployeeDto.role_id !== undefined
        ? this.prisma.role.findUnique({
            where: { id: createEmployeeDto.role_id },
            select: { id: true },
          })
        : this.prisma.role.findUnique({
            where: { name: 'EMPLOYEE' },
            select: { id: true },
          }),
    ]);

    if (!department) {
      throw new UnprocessableEntityException(
        'Referenced department does not exist.',
      );
    }

    if (!role) {
      throw new UnprocessableEntityException(
        createEmployeeDto.role_id !== undefined
          ? 'Referenced role does not exist.'
          : 'Default EMPLOYEE role does not exist.',
      );
    }

    const passwordHash = await bcrypt.hash(
      createEmployeeDto.initial_password,
      10,
    );
    const hireDate = new Date(`${createEmployeeDto.hire_date}T00:00:00.000Z`);

    try {
      const employee = await this.prisma.employee.create({
        data: {
          employeeNumber: createEmployeeDto.employee_number,
          fullName: createEmployeeDto.full_name,
          email: createEmployeeDto.email,
          phone: createEmployeeDto.phone ?? null,
          departmentId: department.id,
          roleId: role.id,
          hireDate,
          employmentStatus: createEmployeeDto.employment_status,
          passwordHash,
        },
        select: {
          id: true,
          employeeNumber: true,
          fullName: true,
          email: true,
          phone: true,
          hireDate: true,
          employmentStatus: true,
          isActive: true,
          createdAt: true,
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
          created_at: employee.createdAt.toISOString(),
        },
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'Employee number or email already exists.',
          );
        }
        if (error.code === 'P2003') {
          throw new UnprocessableEntityException(
            'Referenced department or role does not exist.',
          );
        }
      }
      throw error;
    }
  }

  async findAll(query: QueryEmployeesDto) {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const search = query.search?.trim();

    const where: Prisma.EmployeeWhereInput = {
      ...(query.department_id !== undefined && {
        departmentId: query.department_id,
      }),
      ...(query.employment_status !== undefined && {
        employmentStatus: query.employment_status,
      }),
      ...(query.is_active !== undefined && {
        isActive: query.is_active,
      }),
      ...(search
        ? {
            OR: [
              { employeeNumber: { contains: search, mode: 'insensitive' } },
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, employees] = await Promise.all([
      this.prisma.employee.count({ where }),
      this.prisma.employee.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
      }),
    ]);

    return {
      data: employees.map((employee) => ({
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
      })),
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    };
  }

  findOne(id: number) {
    return `This action returns a #${id} employee`;
  }

  update(id: number, updateEmployeeDto: UpdateEmployeeDto) {
    return `This action updates a #${id} employee`;
  }

  remove(id: number) {
    return `This action removes a #${id} employee`;
  }
}
