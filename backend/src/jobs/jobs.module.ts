import { Global, Module } from '@nestjs/common';
import { QueueService } from './queue.service';
import { WorkerService } from './worker.service';
import { ContactProcessor } from './processors/contact.processor';
import { VoucherLogProcessor } from './processors/voucher-log.processor';
import { ContactExportProcessor } from './processors/contact-export.processor';
import { BaseDomainProcessor } from './processors/base-domain.processor';
import { BackupProcessor } from './processors/backup.processor';

@Global()
@Module({
  providers: [
    QueueService,
    WorkerService,
    ContactProcessor,
    VoucherLogProcessor,
    ContactExportProcessor,
    BaseDomainProcessor,
    BackupProcessor,
  ],
  exports: [QueueService],
})
export class JobsModule {}
