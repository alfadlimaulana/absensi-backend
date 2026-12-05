import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { QueryAttendancesDto } from './dto/query-attendances.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class AttendancesService implements OnModuleInit {
  private readonly logger = new Logger(AttendancesService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.bucketName = this.configService.getOrThrow<string>('S3_BUCKET_NAME');
    this.s3Client = new S3Client({
      endpoint: this.configService.getOrThrow<string>('S3_ENDPOINT'),
      region: this.configService.get<string>('S3_REGION', 'us-east-1'),
      credentials: {
        accessKeyId: this.configService.getOrThrow<string>('S3_ACCESS_KEY'),
        secretAccessKey: this.configService.getOrThrow<string>('S3_SECRET_KEY'),
      },
      forcePathStyle: true,
    });
  }

  private signPhotoUrl(photoKey: string) {
    return getSignedUrl(
      this.s3Client,
      new GetObjectCommand({ Bucket: this.bucketName, Key: photoKey }),
      {
        expiresIn: Number(
          this.configService.get<string>('S3_SIGNED_URL_EXPIRES_IN', '3600'),
        ),
      },
    );
  }

  async onModuleInit() {
    try {
      await this.s3Client.send(
        new HeadBucketCommand({ Bucket: this.bucketName }),
      );
    } catch {
      this.logger.warn(`Bucket "${this.bucketName}" not found, creating it.`);
      try {
        await this.s3Client.send(
          new CreateBucketCommand({ Bucket: this.bucketName }),
        );
      } catch (createError) {
        this.logger.error(
          `Failed to create bucket "${this.bucketName}".`,
          createError instanceof Error ? createError.stack : undefined,
        );
      }
    }
  }

  async create(
    employeeId: string,
    createAttendanceDto: CreateAttendanceDto,
    photo: Express.Multer.File,
  ) {
    const timeZone = this.configService.get<string>(
      'APP_TIMEZONE',
      'Asia/Jakarta',
    );
    const dateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const workDate = new Date(`${dateStr}T00:00:00.000Z`);

    const existing = await this.prisma.attendance.findUnique({
      where: {
        employeeId_workDate: {
          employeeId,
          workDate,
        },
      },
    });

    if (existing) {
      throw new ConflictException(
        'Attendance for today has already been submitted.',
      );
    }

    const ext = MIME_TO_EXT[photo.mimetype] ?? 'bin';
    const photoKey = `attendances/${employeeId}/${dateStr}-${randomUUID()}.${ext}`;

    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: photoKey,
          Body: photo.buffer,
          ContentType: photo.mimetype,
        }),
      );
    } catch (error) {
      this.logger.error(
        'Failed to upload attendance photo.',
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException(
        'Failed to upload attendance photo.',
      );
    }

    try {
      const attendance = await this.prisma.attendance.create({
        data: {
          employeeId,
          workDate,
          photoKey,
          notes: createAttendanceDto.notes ?? null,
        },
      });

      return {
        data: {
          id: attendance.id,
          employee_id: attendance.employeeId,
          work_date: dateStr,
          attendance_at: attendance.attendanceAt.toISOString(),
          notes: attendance.notes,
          photo_url: await this.signPhotoUrl(attendance.photoKey),
        },
      };
    } catch (error) {
      await this.s3Client
        .send(
          new DeleteObjectCommand({
            Bucket: this.bucketName,
            Key: photoKey,
          }),
        )
        .catch(() => undefined);

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Attendance for today has already been submitted.',
        );
      }
      throw error;
    }
  }

  async findMine(employeeId: string) {
    const timeZone = this.configService.get<string>(
      'APP_TIMEZONE',
      'Asia/Jakarta',
    );
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const fromDate = new Date(`${todayStr}T00:00:00.000Z`);
    fromDate.setUTCDate(fromDate.getUTCDate() - 6);

    const attendances = await this.prisma.attendance.findMany({
      where: {
        employeeId,
        workDate: { gte: fromDate },
      },
      orderBy: [{ workDate: 'desc' }, { attendanceAt: 'desc' }],
      select: {
        id: true,
        workDate: true,
        attendanceAt: true,
        photoKey: true,
        notes: true,
      },
    });

    return {
      data: await Promise.all(
        attendances.map(async (attendance) => ({
          id: attendance.id,
          work_date: attendance.workDate.toISOString().slice(0, 10),
          attendance_at: attendance.attendanceAt.toISOString(),
          notes: attendance.notes,
          photo_url: await this.signPhotoUrl(attendance.photoKey),
        })),
      ),
    };
  }

  async findAll(query: QueryAttendancesDto) {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const search = query.search?.trim();

    const where: Prisma.AttendanceWhereInput = {
      ...((search || query.department_id !== undefined) && {
        employee: {
          ...(query.department_id !== undefined && {
            departmentId: query.department_id,
          }),
          ...(search && {
            OR: [
              { employeeNumber: { contains: search, mode: 'insensitive' } },
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
      }),
      ...((query.from_date !== undefined || query.to_date !== undefined) && {
        workDate: {
          ...(query.from_date !== undefined && {
            gte: new Date(`${query.from_date}T00:00:00.000Z`),
          }),
          ...(query.to_date !== undefined && {
            lte: new Date(`${query.to_date}T00:00:00.000Z`),
          }),
        },
      }),
    };

    const [total, attendances] = await Promise.all([
      this.prisma.attendance.count({ where }),
      this.prisma.attendance.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ workDate: 'desc' }, { attendanceAt: 'desc' }],
        select: {
          id: true,
          workDate: true,
          attendanceAt: true,
          notes: true,
          photoKey: true,
          employee: {
            select: {
              id: true,
              employeeNumber: true,
              fullName: true,
              department: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      data: await Promise.all(
        attendances.map(async (attendance) => ({
          id: attendance.id,
          employee: {
            id: attendance.employee.id,
            employee_number: attendance.employee.employeeNumber,
            full_name: attendance.employee.fullName,
            department: {
              id: attendance.employee.department.id,
              name: attendance.employee.department.name,
            },
          },
          work_date: attendance.workDate.toISOString().slice(0, 10),
          attendance_at: attendance.attendanceAt.toISOString(),
          notes: attendance.notes,
          photo_url: await this.signPhotoUrl(attendance.photoKey),
        })),
      ),
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    };
  }

  findOne(id: number) {
    return `This action returns a #${id} attendance`;
  }

  update(id: number, updateAttendanceDto: UpdateAttendanceDto) {
    return `This action updates a #${id} attendance`;
  }

  remove(id: number) {
    return `This action removes a #${id} attendance`;
  }
}
