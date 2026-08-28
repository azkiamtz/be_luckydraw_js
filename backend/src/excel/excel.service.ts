import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CryptService } from '../common/crypt.service';
import { formatYmdHis } from '../common/datetime';
import { AuthUser } from '../auth/auth.types';
import { testerdevUsernameWhere } from '../admin/common/testerdev';

@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypt: CryptService,
  ) {}

  /**
   * Stream contacts matching `where` into an xlsx file (memory efficient,
   * 1000-row DB chunks). Mirrors App\Exports\Contact: decrypt phone, escape
   * Excel formula characters, header row bold.
   *
   * `isCancelled` is polled between chunks so a cancelled export stops early
   * (a fix over the Laravel version which ignored cancellation mid-run).
   */
  async generateContactExport(
    filePath: string,
    where: Prisma.ContactWhereInput,
    isCancelled?: () => Promise<boolean>,
  ): Promise<number> {
    const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ filename: filePath, useStyles: true });
    const sheet = workbook.addWorksheet('Contacts');

    sheet.columns = [
      { header: 'Tanggal ditambah', key: 'created_at', width: 22 },
      { header: 'Nama kontak', key: 'name', width: 30 },
      { header: 'Nomor kontak', key: 'phone', width: 22 },
      { header: 'IP Address', key: 'ip', width: 20 },
    ];
    sheet.getRow(1).font = { bold: true, size: 12 };
    sheet.getRow(1).commit();

    let total = 0;
    let cursorId: number | undefined;
    const chunkSize = 1000;

    // eslint-disable-next-line no-constant-condition
    while (true) {
      if (isCancelled && (await isCancelled())) {
        break;
      }

      const batch = await this.prisma.contact.findMany({
        where,
        orderBy: { id: 'asc' },
        take: chunkSize,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
        select: { id: true, createdAt: true, name: true, phone: true, ipAddress: true },
      });

      if (batch.length === 0) break;

      for (const item of batch) {
        total++;
        try {
          const phone = item.phone ? this.crypt.decryptString(item.phone) : '';
          sheet
            .addRow({
              created_at: formatYmdHis(item.createdAt),
              name: this.escapeFormula(item.name),
              phone: this.escapeFormula(phone),
              ip: this.escapeFormula(item.ipAddress),
            })
            .commit();
        } catch (error) {
          sheet
            .addRow({
              created_at: formatYmdHis(item.createdAt),
              name: item.name ?? 'ERROR',
              phone: `ERROR: ${(error as Error).message}`,
              ip: item.ipAddress ?? '',
            })
            .commit();
        }

        if (total % 10000 === 0) {
          this.logger.log(`Contact Export Progress: ${total} rows processed`);
        }
      }

      cursorId = batch[batch.length - 1].id;
      if (batch.length < chunkSize) break;
    }

    await workbook.commit();
    this.logger.log(`Contact Export Completed: Total ${total} rows`);
    return total;
  }

  /** Build the voucher logs xlsx buffer for a date range (sync download). */
  async generateVoucherLogsExport(
    startDate: Date,
    endDate: Date,
    user?: AuthUser,
  ): Promise<Buffer> {
    const logs = await this.prisma.voucherLog.findMany({
      where: {
        claimAt: { gte: startDate, lte: endDate },
        ...testerdevUsernameWhere(user),
      },
      orderBy: { claimAt: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Voucher Logs');
    sheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Kode Voucher', key: 'code', width: 38 },
      { header: 'Username', key: 'username', width: 20 },
      { header: 'Hadiah', key: 'prize', width: 20 },
      { header: 'IP Address', key: 'ip', width: 18 },
      { header: 'User Agent', key: 'agent', width: 40 },
      { header: 'Tanggal Klaim', key: 'claim_at', width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const log of logs) {
      sheet.addRow({
        id: log.id,
        code: log.code,
        username: log.username,
        prize: log.prize,
        ip: log.ipAddress,
        agent: log.agent,
        claim_at: log.claimAt ? formatYmdHis(log.claimAt) : '-',
      });
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  private escapeFormula(value: string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return value ?? '';
    }
    const str = String(value);
    if (/^[=+\-@^]/.test(str)) {
      return `'${str}`;
    }
    return str;
  }
}
