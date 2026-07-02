import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { Permissions } from '../../auth/permissions.decorator';
import { parseListQuery } from '../common/list-query';
import { parseSingleFileUpload } from '../common/multipart';
import { AssetsService } from './assets.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/assets')
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  @Permissions('asset.view')
  list(@Query() query: Record<string, unknown>) {
    return this.assets.list(parseListQuery(query));
  }

  @Post()
  @Permissions('asset.create')
  async create(@Req() req: FastifyRequest) {
    const { fields, file } = await parseSingleFileUpload(req);
    return this.assets.create(fields.title, file);
  }

  @Put(':id')
  @Permissions('asset.edit')
  async update(@Param('id', ParseIntPipe) id: number, @Req() req: FastifyRequest) {
    const { fields, file } = await parseSingleFileUpload(req);
    return this.assets.update(id, fields.title, file);
  }

  @Patch(':id/title')
  @Permissions('asset.edit')
  updateTitle(@Param('id', ParseIntPipe) id: number, @Body() body: { title: string }) {
    return this.assets.updateTitle(id, body.title);
  }

  @Delete(':id')
  @Permissions('asset.delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.assets.remove(id);
  }

  @Post('bulk-delete')
  @Permissions('asset.delete')
  bulkDelete(@Body() body: { ids: number[] }) {
    return this.assets.removeMany(body.ids ?? []);
  }
}
