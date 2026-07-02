import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { RedisService } from '../redis/redis.service';
import {
  BackupPayload,
  BaseDomainPayload,
  ContactExportPayload,
  ContactUpsertPayload,
  JobName,
  queueNameFor,
  VoucherLogPayload,
} from './queue.constants';

/** Dispatches background jobs, replacing Laravel's `dispatch(new Job(...))`. */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queue: Queue;

  constructor(redis: RedisService, config: ConfigService) {
    this.queue = new Queue(queueNameFor(config.get<string>('GROUP_CODE')), {
      connection: redis.connectionOptions,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }

  dispatchContactUpsert(payload: ContactUpsertPayload) {
    return this.queue.add(JobName.ContactUpsert, payload);
  }

  dispatchVoucherLog(payload: VoucherLogPayload) {
    return this.queue.add(JobName.VoucherLog, payload);
  }

  dispatchContactExport(payload: ContactExportPayload) {
    // Long-running export: 1 hour timeout equivalent handled in worker lock settings.
    return this.queue.add(JobName.ContactExport, payload, { attempts: 3 });
  }

  dispatchBaseDomain(payload: BaseDomainPayload) {
    return this.queue.add(JobName.BaseDomain, payload);
  }

  dispatchBackup(payload: BackupPayload) {
    return this.queue.add(JobName.Backup, payload, { attempts: 1 });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
