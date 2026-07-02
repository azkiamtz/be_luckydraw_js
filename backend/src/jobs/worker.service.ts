import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Worker } from 'bullmq';
import { RedisService } from '../redis/redis.service';
import { JobName, queueNameFor } from './queue.constants';
import { ContactProcessor } from './processors/contact.processor';
import { VoucherLogProcessor } from './processors/voucher-log.processor';
import { ContactExportProcessor } from './processors/contact-export.processor';
import { BaseDomainProcessor } from './processors/base-domain.processor';
import { BackupProcessor } from './processors/backup.processor';

/** Boots a single BullMQ worker that routes jobs to their processors. */
@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private worker?: Worker;

  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly contact: ContactProcessor,
    private readonly voucherLog: VoucherLogProcessor,
    private readonly contactExport: ContactExportProcessor,
    private readonly baseDomain: BaseDomainProcessor,
    private readonly backup: BackupProcessor,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker(
      queueNameFor(this.config.get<string>('GROUP_CODE')),
      async (job: Job) => {
        switch (job.name) {
          case JobName.ContactUpsert:
            return this.contact.handle(job.data);
          case JobName.VoucherLog:
            return this.voucherLog.handle(job.data);
          case JobName.ContactExport:
            return this.contactExport.handle(job.data);
          case JobName.BaseDomain:
            return this.baseDomain.handle(job.data);
          case JobName.Backup:
            return this.backup.handle(job.data);
          default:
            this.logger.warn(`Unknown job: ${job.name}`);
            return undefined;
        }
      },
      {
        connection: this.redis.connectionOptions,
        concurrency: 5,
        // Long lock for big contact exports (Laravel used a 1h job timeout).
        lockDuration: 3_600_000,
      },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Job ${job?.name} (${job?.id}) failed: ${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
