import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { CurrentUser, Permissions } from '../../auth/permissions.decorator';
import { AuthUser } from '../../auth/auth.types';
import { DEV_PERMISSION } from '../permissions.constants';
import { DevService } from './dev.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions(DEV_PERMISSION)
@Controller('admin-api/dev')
export class DevController {
  constructor(private readonly dev: DevService) {}

  @Get('telegram-key')
  getTelegramKey() {
    return this.dev.getTelegramKey();
  }

  @Post('telegram-key/regenerate')
  regenerateTelegramKey() {
    return this.dev.regenerateTelegramKey();
  }

  @Post('backup')
  backup(@Body() body: { telegram_chat_id?: string }, @CurrentUser() user: AuthUser) {
    return this.dev.triggerBackup(body?.telegram_chat_id ?? '', user.email);
  }

  @Post('truncate/contacts')
  truncateContacts() {
    return this.dev.truncateContacts();
  }

  @Post('truncate/contact-logs')
  truncateContactLogs() {
    return this.dev.truncateContactLogs();
  }

  @Post('truncate/telegram-users')
  truncateTelegramUsers() {
    return this.dev.truncateTelegramUsers();
  }

  @Post('truncate/voucher-logs')
  truncateVoucherLogs() {
    return this.dev.truncateVoucherLogs();
  }

  @Post('truncate/vouchers')
  truncateVouchers() {
    return this.dev.truncateVouchers();
  }

  @Post('purge')
  purge(
    @Body() body: { from?: string; to?: string; vouchers?: boolean; voucher_logs?: boolean },
  ) {
    return this.dev.purgeByDateRange(body?.from ?? '', body?.to ?? '', {
      vouchers: !!body?.vouchers,
      voucherLogs: !!body?.voucher_logs,
    });
  }
}
