import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import FormData from 'form-data';

/**
 * Client for the existing external Node service (dlucky.linklunk.cloud).
 * Behaviour is kept identical to the Laravel jobs/commands that call it.
 */
@Injectable()
export class ExternalService {
  private readonly logger = new Logger(ExternalService.name);

  constructor(private readonly config: ConfigService) {}

  /** Shared secret sent as X-API-Key to the external service (matches its API_KEY). */
  private apiKey(): string {
    return this.config.get<string>('TELEGRAM_API_KEY') || '';
  }

  /** POST the generated export file (multipart) to the export delivery endpoint. */
  async sendExported(params: {
    method: 'email' | 'telegram';
    group: string;
    ipUser: string | null;
    email?: string | null;
    telegramChatId?: string | null;
    file: Buffer;
    filename: string;
    contentType?: string;
  }): Promise<{ ok: boolean; body: string }> {
    const url =
      this.config.get<string>('TELEGRAM_EXPORT_URL') || 'http://localhost:3000/send-exported';

    const form = new FormData();
    form.append('method', params.method);
    form.append('group', params.group);
    form.append('ip_user', params.ipUser ?? '');
    if (params.method === 'email') {
      form.append('email', params.email ?? '');
    } else {
      form.append('telegram_chat_id', params.telegramChatId ?? '');
    }
    form.append('file', params.file, {
      filename: params.filename,
      contentType: params.contentType,
    });

    try {
      const response = await axios.post(url, form, {
        headers: { ...form.getHeaders(), 'X-API-Key': this.apiKey() },
        timeout: 300_000,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        validateStatus: () => true,
      });
      const ok = response.status >= 200 && response.status < 300;
      const body = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
      return { ok, body };
    } catch (error) {
      return { ok: false, body: (error as Error).message };
    }
  }

  /** Sync the panel's backend domain to the external service. */
  async saveBaseDomain(domain: string): Promise<void> {
    const url =
      this.config.get<string>('BASE_DOMAIN_SYNC_URL') ||
      'https://dlucky.linklunk.cloud/save-base-domain';
    const code = this.config.get<string>('GROUP_CODE') || 'dhx4d';

    try {
      const response = await axios.post(
        url,
        { code, domain },
        {
          headers: { 'X-API-Key': this.apiKey() },
          validateStatus: () => true,
          timeout: 30_000,
        },
      );
      if (response.status >= 200 && response.status < 300) {
        this.logger.log(`Base domain saved successfully: ${domain}`);
      } else {
        this.logger.error(`Failed to save base domain: ${JSON.stringify(response.data)}`);
      }
    } catch (error) {
      this.logger.error(`Failed to save base domain: ${(error as Error).message}`);
    }
  }

  /** Sync the generated Telegram verification key to the external service. */
  async syncTelegramKey(key: string): Promise<{ ok: boolean; body: string }> {
    const base = this.config.get<string>('TELEGRAM_API_URL') || 'http://localhost:3000';
    const apiKey = this.config.get<string>('TELEGRAM_API_KEY') || 'secret';
    const appUrl = this.config.get<string>('APP_URL') || 'http://localhost';

    try {
      const response = await axios.post(
        `${base}/api/telegram/sync-key`,
        { key, domain: appUrl },
        {
          headers: { 'X-API-Key': apiKey },
          timeout: 10_000,
          validateStatus: () => true,
        },
      );
      const ok = response.status >= 200 && response.status < 300;
      const body = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
      return { ok, body };
    } catch (error) {
      return { ok: false, body: (error as Error).message };
    }
  }
}
