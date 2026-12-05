import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class AttendancesService {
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
    } catch {
      throw new InternalServerErrorException('Failed to upload attendance photo.');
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
          photo_url: `/api/attendances/${attendance.id}/photo`,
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

  findAll() {
    return `This action returns all attendances`;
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
