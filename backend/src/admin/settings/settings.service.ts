import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { QueueService } from '../../jobs/queue.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  async get() {
    const settings = await this.prisma.setting.findMany({
      where: { key: { in: ['backend_domain', 'terms', 'telegram_verification_key', 'zonk_text'] } },
    });
    const map = new Map(settings.map((s) => [s.key, s.value]));
    return {
      backend_domain: map.get('backend_domain') ?? '',
      terms: map.get('terms') ?? '',
      telegram_verification_key: map.get('telegram_verification_key') ?? null,
      zonk_text: map.get('zonk_text') ?? '[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru',
    };
  }

  /**
   * Save backend_domain, terms, and zonk_text (terms is HTML from the editor, stored as-is
   * exactly like the public get-terms endpoint expects). Dispatches the
   * BaseDomain sync job when the domain changes (mirrors SettingWidget::submit).
   */
  async update(body: { backend_domain?: string; terms?: string; zonk_text?: string }) {
    if (body.backend_domain !== undefined) {
      const current = await this.prisma.setting.findUnique({ where: { key: 'backend_domain' } });
      if (!current || current.value !== body.backend_domain) {
        await this.queue.dispatchBaseDomain({ domain: body.backend_domain });
      }
      await this.upsert('backend_domain', body.backend_domain);
    }

    if (body.terms !== undefined) {
      await this.upsert('terms', body.terms ?? '');
    }

    if (body.zonk_text !== undefined) {
      const zonkText = (body.zonk_text ?? '').slice(0, 100);
      await this.upsert('zonk_text', zonkText);
    }

    return { message: 'Pengaturan berhasil disimpan!' };
  }

  private async upsert(key: string, value: string) {
    await this.prisma.setting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }
}
