import { Module } from '@nestjs/common';
import { PublicApiController } from './public-api.controller';
import { TelegramApiController } from './telegram-api.controller';
import { MiscController } from './misc.controller';

@Module({
  controllers: [PublicApiController, TelegramApiController, MiscController],
})
export class PublicApiModule {}
