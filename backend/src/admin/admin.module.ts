import { Module } from '@nestjs/common';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';
import { AssetsController } from './assets/assets.controller';
import { AssetsService } from './assets/assets.service';
import { PrizesController } from './prizes/prizes.controller';
import { PrizesService } from './prizes/prizes.service';
import { VouchersController } from './vouchers/vouchers.controller';
import { VouchersService } from './vouchers/vouchers.service';
import { ContactsController } from './contacts/contacts.controller';
import { ContactsService } from './contacts/contacts.service';
import { VoucherLogsController } from './voucher-logs/voucher-logs.controller';
import { VoucherLogsService } from './voucher-logs/voucher-logs.service';
import { TelegramUsersController } from './telegram-users/telegram-users.controller';
import { TelegramUsersService } from './telegram-users/telegram-users.service';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { BrandConfigController } from './config/config.controller';
import { DevController } from './dev/dev.controller';
import { DevService } from './dev/dev.service';

@Module({
  controllers: [
    UsersController,
    AssetsController,
    PrizesController,
    VouchersController,
    ContactsController,
    VoucherLogsController,
    TelegramUsersController,
    SettingsController,
    DashboardController,
    BrandConfigController,
    DevController,
  ],
  providers: [
    UsersService,
    AssetsService,
    PrizesService,
    VouchersService,
    ContactsService,
    VoucherLogsService,
    TelegramUsersService,
    SettingsService,
    DevService,
  ],
})
export class AdminModule {}
