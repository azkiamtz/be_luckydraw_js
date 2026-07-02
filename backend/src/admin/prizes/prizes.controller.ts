import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { Permissions } from '../../auth/permissions.decorator';
import { parseListQuery } from '../common/list-query';
import { PrizesService } from './prizes.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/prizes')
export class PrizesController {
  constructor(private readonly prizes: PrizesService) {}

  @Get()
  @Permissions('prize.view')
  list(@Query() query: Record<string, unknown>) {
    return this.prizes.list(parseListQuery(query));
  }

  @Get('meta')
  @Permissions('prize.view')
  meta() {
    return this.prizes.meta();
  }

  @Post()
  @Permissions('prize.create')
  create(@Body() body: any) {
    return this.prizes.create(body);
  }

  @Put(':id')
  @Permissions('prize.edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.prizes.update(id, body);
  }

  @Delete(':id')
  @Permissions('prize.delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.prizes.remove(id);
  }

  @Post('bulk-delete')
  @Permissions('prize.delete')
  bulkDelete(@Body() body: { ids: number[] }) {
    return this.prizes.removeMany(body.ids ?? []);
  }
}
