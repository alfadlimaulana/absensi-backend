import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseInterceptors,
  UploadedFile,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  Req,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttendancesService } from './attendances.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { QueryAttendancesDto } from './dto/query-attendances.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';

@Controller('attendances')
export class AttendancesController {
  constructor(private readonly attendancesService: AttendancesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('photo'))
  create(
    @Req() req: { user?: { id?: string } },
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    photo: Express.Multer.File,
    @Body() createAttendanceDto: CreateAttendanceDto,
  ) {
    const employeeId = req.user?.id;
    if (!employeeId) {
      throw new UnauthorizedException('Authenticated employee is required.');
    }

    return this.attendancesService.create(
      employeeId,
      createAttendanceDto,
      photo,
    );
  }

  @Get('me')
  findMine(@Req() req: { user?: { id?: string } }) {
    const employeeId = req.user?.id;
    if (!employeeId) {
      throw new UnauthorizedException('Authenticated employee is required.');
    }

    return this.attendancesService.findMine(employeeId);
  }

  @Roles('HRD_ADMIN')
  @Get()
  findAll(@Query() query: QueryAttendancesDto) {
    return this.attendancesService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.attendancesService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAttendanceDto: UpdateAttendanceDto) {
    return this.attendancesService.update(+id, updateAttendanceDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.attendancesService.remove(+id);
  }
}
