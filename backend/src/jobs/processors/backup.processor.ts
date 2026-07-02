import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { ExternalService } from '../../external/external.service';
import { BackupPayload } from '../queue.constants';

/**
 * Dumps the PostgreSQL database with `pg_dump` (custom, compressed format) and
 * sends the file to a Telegram chat via the external delivery service.
 * Requires the `pg_dump` binary (postgresql-client) on the host.
 */
@Injectable()
export class BackupProcessor {
  private readonly logger = new Logger(BackupProcessor.name);

  constructor(
    private readonly config: ConfigService,
    private readonly external: ExternalService,
  ) {}

  async handle(payload: BackupPayload): Promise<void> {
    const databaseUrl = this.config.get<string>('DATABASE_URL') || '';
    const dbName = this.databaseName(databaseUrl);
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
    const filename = `backup-${dbName}-${stamp}.dump`;
    const filePath = join(tmpdir(), `${randomBytes(12).toString('hex')}-${filename}`);

    try {
      await this.runPgDump(databaseUrl, filePath);

      const file = await fs.readFile(filePath);
      const group = `BACKUP ${this.config.get<string>('GROUP_NAME') || 'LUCKYDRAW'}`;

      const result = await this.external.sendExported({
        method: 'telegram',
        group,
        ipUser: 'backup-job',
        telegramChatId: payload.telegramChatId,
        file,
        filename,
        contentType: 'application/octet-stream',
      });

      if (result.ok) {
        this.logger.log(
          `Backup sent to Telegram ${payload.telegramChatId} (requested by ${payload.requestedBy})`,
        );
      } else {
        throw new Error(`Backup delivery failed: ${result.body}`);
      }
    } catch (error) {
      const message = (error as Error).message;
      this.logger.error(`Backup failed (requested by ${payload.requestedBy}): ${message}`);
      // Best-effort Telegram failure notification (no UI log by design).
      await this.notifyFailure(payload.telegramChatId, message);
    } finally {
      await fs.unlink(filePath).catch(() => undefined);
    }
  }

  /** Send a small failure notice to Telegram so the dev is informed on error. */
  private async notifyFailure(chatId: string, errorMessage: string): Promise<void> {
    try {
      const group = `BACKUP GAGAL ${this.config.get<string>('GROUP_NAME') || 'LUCKYDRAW'}`;
      const stamp = new Date().toISOString();
      const note = Buffer.from(
        `Backup database GAGAL\nWaktu: ${stamp}\nError: ${errorMessage}\n`,
        'utf8',
      );
      await this.external.sendExported({
        method: 'telegram',
        group,
        ipUser: 'backup-job',
        telegramChatId: chatId,
        file: note,
        filename: `backup-GAGAL-${Date.now()}.txt`,
        contentType: 'application/octet-stream',
      });
    } catch (e) {
      this.logger.error(`Failed to send backup failure notice: ${(e as Error).message}`);
    }
  }

  private runPgDump(databaseUrl: string, filePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // -Fc = custom compressed format; connection taken from the URL via -d.
      const child = spawn('pg_dump', ['-Fc', '-d', databaseUrl, '-f', filePath], {
        stdio: ['ignore', 'ignore', 'pipe'],
      });

      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });
      child.on('error', (err) => {
        reject(new Error(`pg_dump failed to start (is postgresql-client installed?): ${err.message}`));
      });
      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`pg_dump exited with code ${code}: ${stderr.trim()}`));
        }
      });
    });
  }

  private databaseName(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.pathname.replace(/^\//, '').split('?')[0] || 'database';
    } catch {
      return 'database';
    }
  }
}
