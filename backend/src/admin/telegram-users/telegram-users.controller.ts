import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { Permissions } from '../../auth/permissions.decorator';
import { parseListQuery } from '../common/list-query';
import { TelegramUsersService } from './telegram-users.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/telegram-users')
export class TelegramUsersController {
  constructor(private readonly telegramUsers: TelegramUsersService) {}

  @Get()
  @Permissions('telegramuser.view')
  list(@Query() query: Record<string, unknown>) {
    return this.telegramUsers.list(parseListQuery(query), query.is_active as string);
  }

  @Post(':id/toggle')
  @Permissions('telegramuser.view')
  toggle(@Param('id', ParseIntPipe) id: number) {
    return this.telegramUsers.toggle(id);
  }

  @Post('bulk-activate')
  @Permissions('telegramuser.view')
  bulkActivate(@Body() body: { ids: number[] }) {
    return this.telegramUsers.bulkSetActive(body.ids ?? [], true);
  }

  @Post('bulk-deactivate')
  @Permissions('telegramuser.view')
  bulkDeactivate(@Body() body: { ids: number[] }) {
    return this.telegramUsers.bulkSetActive(body.ids ?? [], false);
  }
}
