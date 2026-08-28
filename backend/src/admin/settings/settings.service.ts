import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { QueueService } from '../../jobs/queue.service';
import { RedisService } from '../../redis/redis.service';
import { AuthUser } from '../../auth/auth.types';
import { DEV_ROLE } from '../permissions.constants';

const DEFAULT_ZONK_TEXT = '[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly redis: RedisService,
  ) {}

  async get() {
    const settings = await this.prisma.setting.findMany({
      where: {
        key: { in: ['backend_domain', 'terms', 'telegram_verification_key', 'zonk_text', 'zonk_enabled'] },
      },
    });
    const map = new Map(settings.map((s) => [s.key, s.value]));
    return {
      backend_domain: map.get('backend_domain') ?? '',
      terms: map.get('terms') ?? '',
      telegram_verification_key: map.get('telegram_verification_key') ?? null,
      zonk_text: map.get('zonk_text') ?? DEFAULT_ZONK_TEXT,
      zonk_enabled: map.get('zonk_enabled') === 'true',
    };
  }

  /** Whether the zonk feature flag is currently ON. */
  async isZonkEnabled(): Promise<boolean> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'zonk_enabled' } });
    return row?.value === 'true';
  }

  /**
   * Save backend_domain, terms, zonk_text, and zonk_enabled.
   * Only role `dev` may change zonk_enabled. zonk_text is ignored while feature is off.
   */
  async update(
    body: { backend_domain?: string; terms?: string; zonk_text?: string; zonk_enabled?: boolean },
    user: AuthUser,
  ) {
    const isDev = user.roles.includes(DEV_ROLE);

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

    if (body.zonk_enabled !== undefined) {
      if (!isDev) {
        throw new ForbiddenException('Hanya role dev yang dapat mengaktifkan/menonaktifkan fitur zonk.');
      }
      await this.upsert('zonk_enabled', body.zonk_enabled ? 'true' : 'false');
      // Public /api/prizes caches is_zonk — bust so APK sees the new flag immediately
      await this.redis.forget('prizes_list');
    }

    const zonkEnabled =
      body.zonk_enabled !== undefined ? Boolean(body.zonk_enabled) : await this.isZonkEnabled();

    if (body.zonk_text !== undefined && zonkEnabled) {
      await this.upsert('zonk_text', (body.zonk_text ?? '').slice(0, 100));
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
