import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { CommonModule } from './common/common.module';
import { StorageModule } from './storage/storage.module';
import { ExternalModule } from './external/external.module';
import { ExcelModule } from './excel/excel.module';
import { JobsModule } from './jobs/jobs.module';
import { AuthModule } from './auth/auth.module';
import { PublicApiModule } from './public-api/public-api.module';
import { AdminModule } from './admin/admin.module';
import { SpaController } from './spa.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    CommonModule,
    StorageModule,
    ExternalModule,
    ExcelModule,
    JobsModule,
    AuthModule,
    PublicApiModule,
    AdminModule,
  ],
  controllers: [SpaController],
})
export class AppModule {}
