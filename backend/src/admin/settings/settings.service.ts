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
      where: { key: { in: ['backend_domain', 'terms', 'telegram_verification_key'] } },
    });
    const map = new Map(settings.map((s) => [s.key, s.value]));
    return {
      backend_domain: map.get('backend_domain') ?? '',
      terms: map.get('terms') ?? '',
      telegram_verification_key: map.get('telegram_verification_key') ?? null,
    };
  }

  /**
   * Save backend_domain and terms (terms is HTML from the editor, stored as-is
   * exactly like the public get-terms endpoint expects). Dispatches the
   * BaseDomain sync job when the domain changes (mirrors SettingWidget::submit).
   */
  async update(body: { backend_domain?: string; terms?: string }) {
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
