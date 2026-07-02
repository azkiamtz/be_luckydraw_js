import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { ExcelService } from '../../excel/excel.service';
import { ExternalService } from '../../external/external.service';
import { ContactExportPayload } from '../queue.constants';

/**
 * Mirrors App\Jobs\sendContactExport: build the contact Excel from the panel
 * filters, POST it to the external delivery service, and update the ContactLog.
 * Adds mid-run cancellation support (a fix over the Laravel version).
 */
@Injectable()
export class ContactExportProcessor {
  private readonly logger = new Logger(ContactExportProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly excel: ExcelService,
    private readonly external: ExternalService,
  ) {}

  async handle(payload: ContactExportPayload): Promise<void> {
    const logId = payload.log_id;
    const filename = `${randomBytes(20).toString('hex')}.xlsx`;
    const filePath = join(tmpdir(), filename);

    try {
      await this.prisma.contactLog.update({
        where: { id: logId },
        data: { exportMessage: 'Generating Excel file... (this may take a while for large datasets)' },
      });

      const where = this.buildWhere(payload.filters);

      const isCancelled = async () => {
        const log = await this.prisma.contactLog.findUnique({
          where: { id: logId },
          select: { status: true },
        });
        return !log || log.status !== 'Process';
      };

      await this.excel.generateContactExport(filePath, where, isCancelled);

      if (await isCancelled()) {
        await this.safeUnlink(filePath);
        return;
      }

      const sendingTo = payload.method === 'email' ? 'email' : 'Telegram';
      this.logger.log(`Sending file via ${sendingTo}...`);
      await this.prisma.contactLog.update({
        where: { id: logId },
        data: { exportMessage: `Sending file via ${sendingTo}...` },
      });

      const file = await fs.readFile(filePath);
      const result = await this.external.sendExported({
        method: payload.method,
        group: payload.group,
        ipUser: payload.ip,
        email: payload.email,
        telegramChatId: payload.telegram_chat_id,
        file,
        filename,
      });

      if (result.ok) {
        const recipient = payload.method === 'email' ? payload.email : 'Telegram user';
        await this.prisma.contactLog.update({
          where: { id: logId },
          data: {
            status: 'Success',
            exportMessage: `Hasil ekspor berhasil diproses untuk dikirimkan via ${payload.method} ke ${recipient}, mohon tunggu antrean.`,
          },
        });
      } else {
        await this.prisma.contactLog.update({
          where: { id: logId },
          data: { status: 'Failed', exportMessage: `Sending failed: ${result.body}` },
        });
      }

      await this.safeUnlink(filePath);
    } catch (error) {
      const message = (error as Error).message;
      await this.prisma.contactLog
        .update({ where: { id: logId }, data: { status: 'Failed', exportMessage: `Error: ${message}` } })
        .catch(() => undefined);
      this.logger.error(`Contact Export Failed (log_id=${logId}): ${message}`);
      await this.safeUnlink(filePath);
    }
  }

  private buildWhere(filters: ContactExportPayload['filters']): Prisma.ContactWhereInput {
    const where: Prisma.ContactWhereInput = {};
    const createdAt: Prisma.DateTimeFilter = {};

    if (filters?.created_at?.handled_from) {
      createdAt.gte = new Date(`${filters.created_at.handled_from}T00:00:00.000Z`);
    }
    if (filters?.created_at?.handled_to) {
      createdAt.lte = new Date(`${filters.created_at.handled_to}T23:59:59.999Z`);
    }
    if (createdAt.gte || createdAt.lte) {
      where.createdAt = createdAt;
    }

    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { ipAddress: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  private async safeUnlink(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch {
      // ignore
    }
  }
}
