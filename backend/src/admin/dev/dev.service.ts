import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { ExternalService } from '../../external/external.service';
import { QueueService } from '../../jobs/queue.service';

const TELEGRAM_KEY_SETTING = 'telegram_verification_key';

@Injectable()
export class DevService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly external: ExternalService,
    private readonly queue: QueueService,
  ) {}

  async getTelegramKey(): Promise<{ key: string | null }> {
    const setting = await this.prisma.setting.findUnique({ where: { key: TELEGRAM_KEY_SETTING } });
    return { key: setting?.value ?? null };
  }

  /** Generate a new 12-char uppercase key, persist it, and sync to the external service. */
  async regenerateTelegramKey(): Promise<{ key: string; synced: boolean; syncMessage: string }> {
    const key = this.randomKey(12);

    await this.prisma.setting.upsert({
      where: { key: TELEGRAM_KEY_SETTING },
      create: { key: TELEGRAM_KEY_SETTING, value: key },
      update: { value: key },
    });

    const result = await this.external.syncTelegramKey(key);
    return { key, synced: result.ok, syncMessage: result.body };
  }

  /** Truncate all contacts (dev only). Resets identity. */
  async truncateContacts(): Promise<{ message: string }> {
    await this.prisma.$executeRawUnsafe('TRUNCATE TABLE "contacts" RESTART IDENTITY');
    return { message: 'Semua data kontak berhasil dihapus.' };
  }

  /** Truncate all contact export logs (dev only). Resets identity. */
  async truncateContactLogs(): Promise<{ message: string }> {
    await this.prisma.$executeRawUnsafe('TRUNCATE TABLE "contact_logs" RESTART IDENTITY');
    return { message: 'Semua log export kontak berhasil dihapus.' };
  }

  /** Truncate all telegram users (dev only). Resets identity. */
  async truncateTelegramUsers(): Promise<{ message: string }> {
    await this.prisma.$executeRawUnsafe('TRUNCATE TABLE "telegram_users" RESTART IDENTITY');
    return { message: 'Semua telegram users berhasil dihapus.' };
  }

  /** Truncate all voucher logs (dev only). Resets identity. */
  async truncateVoucherLogs(): Promise<{ message: string }> {
    await this.prisma.$executeRawUnsafe('TRUNCATE TABLE "voucher_logs" RESTART IDENTITY');
    return { message: 'Semua voucher log berhasil dihapus.' };
  }

  /** Truncate all vouchers (dev only). Resets identity. */
  async truncateVouchers(): Promise<{ message: string }> {
    await this.prisma.$executeRawUnsafe('TRUNCATE TABLE "vouchers" RESTART IDENTITY CASCADE');
    return { message: 'Semua voucher berhasil dihapus.' };
  }

  /**
   * Purge vouchers (by created_at) and/or voucher logs (by claim_at) within a
   * date range (dev only).
   */
  async purgeByDateRange(
    from: string,
    to: string,
    targets: { vouchers: boolean; voucherLogs: boolean },
  ): Promise<{ deletedVouchers: number; deletedVoucherLogs: number; message: string }> {
    if (!from || !to) {
      throw new BadRequestException('Rentang tanggal (dari & sampai) wajib diisi.');
    }
    if (!targets.vouchers && !targets.voucherLogs) {
      throw new BadRequestException('Pilih minimal satu data untuk dibersihkan.');
    }

    const gte = new Date(`${from}T00:00:00.000Z`);
    const lte = new Date(`${to}T23:59:59.999Z`);
    if (Number.isNaN(gte.getTime()) || Number.isNaN(lte.getTime())) {
      throw new BadRequestException('Format tanggal tidak valid.');
    }

    let deletedVouchers = 0;
    let deletedVoucherLogs = 0;

    if (targets.vouchers) {
      deletedVouchers = (
        await this.prisma.voucher.deleteMany({ where: { createdAt: { gte, lte } } })
      ).count;
    }
    if (targets.voucherLogs) {
      deletedVoucherLogs = (
        await this.prisma.voucherLog.deleteMany({ where: { claimAt: { gte, lte } } })
      ).count;
    }

    return {
      deletedVouchers,
      deletedVoucherLogs,
      message: `Terhapus: ${deletedVouchers} voucher, ${deletedVoucherLogs} voucher log.`,
    };
  }

  async triggerBackup(chatId: string, requestedBy: string): Promise<{ message: string }> {
    const trimmed = (chatId || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Telegram chat ID wajib diisi.');
    }
    if (!/^-?\d+$/.test(trimmed)) {
      throw new BadRequestException('Telegram chat ID harus berupa angka.');
    }

    await this.queue.dispatchBackup({ telegramChatId: trimmed, requestedBy });
    return { message: `Backup database sedang diproses dan akan dikirim ke Telegram chat ${trimmed}.` };
  }

  private randomKey(length: number): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out.toUpperCase();
  }
}
