import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptService } from '../../common/crypt.service';
import { QueueService } from '../../jobs/queue.service';
import { ListQuery, PaginatedResult } from '../common/list-query';
import { laravelDate } from '../../common/serialize';

interface DateRange {
  from?: string;
  to?: string;
}

@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypt: CryptService,
    private readonly queue: QueueService,
    private readonly config: ConfigService,
  ) {}

  async list(q: ListQuery, range: DateRange): Promise<PaginatedResult<any>> {
    const where = this.buildWhere(q.search, range);

    const orderBy: Prisma.ContactOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { createdAt: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.contact.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
      }),
      this.prisma.contact.count({ where }),
    ]);

    return {
      data: rows.map((c) => ({
        id: c.id,
        name: c.name,
        phone: this.safeDecrypt(c.phone),
        ip_address: c.ipAddress,
        created_at: laravelDate(c.createdAt),
      })),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async count() {
    return { total: await this.prisma.contact.count() };
  }

  async logs(range: DateRange) {
    const { gte, lte } = this.rangeBoundaries(range, true);
    const logs = await this.prisma.contactLog.findMany({
      where: { exportedAt: { gte, lte } },
      orderBy: { exportedAt: 'desc' },
      take: 50,
    });
    return {
      data: logs.map((l) => ({
        id: l.id,
        email: l.email,
        method: l.method,
        ip_address: l.ipAddress,
        exported_at: laravelDate(l.exportedAt),
        export_message: l.exportMessage,
        status: l.status,
      })),
    };
  }

  async cancelExport(logId: number) {
    const log = await this.prisma.contactLog.findUnique({ where: { id: logId } });
    if (!log) throw new NotFoundException('Log not found');
    if (log.status === 'Process') {
      await this.prisma.contactLog.update({
        where: { id: logId },
        data: { status: 'Failed', exportMessage: 'Export dibatalkan oleh user' },
      });
      return { cancelled: true, message: 'Proses export telah dibatalkan.' };
    }
    return { cancelled: false };
  }

  async export(
    body: { method: 'email' | 'telegram'; email?: string; telegram_user_id?: number; filters?: DateRange & { search?: string } },
    ipAddress: string,
  ) {
    const method = body.method;
    if (method !== 'email' && method !== 'telegram') {
      throw new BadRequestException('Invalid export method.');
    }

    // Only one concurrent export (ContactLog with status Process).
    const running = await this.prisma.contactLog.count({ where: { status: 'Process' } });
    if (running > 0) {
      throw new BadRequestException('Terdapat proses ekspor yang masih berjalan, mohon tunggu.');
    }

    const range: DateRange = { from: body.filters?.from, to: body.filters?.to };
    const search = body.filters?.search ?? null;
    const where = this.buildWhere(search ?? '', range);
    const totalContacts = await this.prisma.contact.count({ where });

    if (method === 'email' && totalContacts > 20000) {
      throw new BadRequestException(
        `Data yang akan di-export: ${totalContacts} kontak. Maksimal 20,000 kontak untuk email. Gunakan Telegram atau filter data terlebih dahulu.`,
      );
    }

    let recipient: string;
    let telegramChatId: string | null = null;
    let email: string | null = null;

    if (method === 'email') {
      if (!body.email) throw new BadRequestException('Email penerima wajib diisi.');
      email = body.email;
      recipient = body.email;
    } else {
      if (!body.telegram_user_id) throw new BadRequestException('Telegram user wajib dipilih.');
      const user = await this.prisma.telegramUser.findUnique({ where: { id: body.telegram_user_id } });
      if (!user) throw new BadRequestException('Telegram user tidak ditemukan');
      telegramChatId = user.chatId;
      recipient = user.username ? `@${user.username}` : `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.chatId;
    }

    const log = await this.prisma.contactLog.create({
      data: {
        email: recipient,
        method: method === 'email' ? 'Email' : 'Telegram',
        ipAddress,
        exportedAt: new Date(),
        exportMessage: 'Proses ekspor sedang dijalankan',
        status: 'Process',
      },
    });

    await this.queue.dispatchContactExport({
      method,
      email,
      telegram_chat_id: telegramChatId,
      group: this.config.get<string>('GROUP_NAME') || 'LUCKYSPIN',
      log_id: log.id,
      ip: ipAddress,
      filters: {
        created_at: { handled_from: range.from ?? null, handled_to: range.to ?? null },
        search,
      },
    });

    return { message: `File akan dikirim via ${method === 'email' ? 'Email' : 'Telegram'} ke: ${recipient}` };
  }

  private buildWhere(search: string, range: DateRange): Prisma.ContactWhereInput {
    const where: Prisma.ContactWhereInput = {};
    const { gte, lte } = this.rangeBoundaries(range, false);
    if (gte || lte) {
      where.createdAt = { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { ipAddress: { contains: search, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  private rangeBoundaries(range: DateRange, defaultLastMonth: boolean): { gte?: Date; lte?: Date } {
    let from = range.from;
    let to = range.to;

    if (!from && !to && defaultLastMonth) {
      const now = new Date();
      const monthAgo = new Date(now);
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      from = monthAgo.toISOString().slice(0, 10);
      to = now.toISOString().slice(0, 10);
    }

    return {
      gte: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
      lte: to ? new Date(`${to}T23:59:59.999Z`) : undefined,
    };
  }

  private safeDecrypt(phone: string | null): string {
    if (!phone) return '';
    try {
      return this.crypt.decryptString(phone);
    } catch {
      return '';
    }
  }
}
