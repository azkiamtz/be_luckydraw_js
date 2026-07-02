import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { Permissions } from '../../auth/permissions.decorator';
import { parseListQuery } from '../common/list-query';
import { ContactsService } from './contacts.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/contacts')
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  @Permissions('contact.view')
  list(@Query() query: Record<string, unknown>) {
    return this.contacts.list(parseListQuery(query), {
      from: query.from as string,
      to: query.to as string,
    });
  }

  @Get('count')
  @Permissions('contact.view')
  count() {
    return this.contacts.count();
  }

  @Get('logs')
  @Permissions('contact.view')
  logs(@Query() query: Record<string, unknown>) {
    return this.contacts.logs({ from: query.from as string, to: query.to as string });
  }

  @Post('logs/:id/cancel')
  @Permissions('contact.export')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.contacts.cancelExport(id);
  }

  @Post('export')
  @Permissions('contact.export')
  export(@Body() body: any, @Req() req: FastifyRequest) {
    return this.contacts.export(body, req.ip || 'unknown');
  }
}
