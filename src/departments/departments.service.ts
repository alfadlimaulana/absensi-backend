import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { QueryDepartmentsDto } from './dto/query-departments.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryDepartmentsDto) {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const search = query.search?.trim();

    const where: Prisma.DepartmentWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [total, departments] = await Promise.all([
      this.prisma.department.count({ where }),
      this.prisma.department.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          description: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              employees: true,
            },
          },
        },
      }),
    ]);

    return {
      data: departments.map((department) => ({
        id: department.id,
        name: department.name,
        description: department.description ?? '',
        employee_count: department._count.employees,
        created_at: department.createdAt.toISOString(),
        updated_at: department.updatedAt.toISOString(),
      })),
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    };
  }

  async findDropdown() {
    const departments = await this.prisma.department.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
      },
    });

    return {
      data: departments,
    };
  }

  async create(createDepartmentDto: CreateDepartmentDto) {
    try {
      const department = await this.prisma.department.create({
        data: {
          name: createDepartmentDto.name,
          description: createDepartmentDto.description ?? null,
        },
        select: {
          id: true,
          name: true,
          description: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return {
        data: {
          id: department.id,
          name: department.name,
          description: department.description ?? '',
          created_at: department.createdAt.toISOString(),
          updated_at: department.updatedAt.toISOString(),
        },
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Department name already exists.');
        }
      }
      throw error;
    }
  }

  async update(id: number, updateDepartmentDto: UpdateDepartmentDto) {
    try {
      const department = await this.prisma.department.update({
        where: { id },
        data: {
          ...(updateDepartmentDto.name !== undefined && {
            name: updateDepartmentDto.name,
          }),
          ...(updateDepartmentDto.description !== undefined && {
            description: updateDepartmentDto.description,
          }),
        },
        select: {
          id: true,
          name: true,
          description: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              employees: true,
            },
          },
        },
      });

      return {
        data: {
          id: department.id,
          name: department.name,
          description: department.description ?? '',
          employee_count: department._count.employees,
          created_at: department.createdAt.toISOString(),
          updated_at: department.updatedAt.toISOString(),
        },
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Department name already exists.');
        }
        if (error.code === 'P2025') {
          throw new NotFoundException('Department does not exist.');
        }
      }
      throw error;
    }
  }

  async remove(id: number) {
    try {
      await this.prisma.department.delete({
        where: { id },
      });

      return {
        data: {
          id,
        },
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundException('Department does not exist.');
        }
        if (error.code === 'P2003') {
          throw new ConflictException(
            'Department still has employees and cannot be deleted.',
          );
        }
      }
      throw error;
    }
  }
}
