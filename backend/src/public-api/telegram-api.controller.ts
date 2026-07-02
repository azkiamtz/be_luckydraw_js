import { Controller, Get, Post, Body, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { PrismaService } from '../prisma/prisma.service';
import { envelope, errorEnvelope, serializeTelegramUser } from '../common/serialize';

/**
 * Public Telegram API. Byte-for-byte reproduction of the Laravel
 * TelegramApiController (envelope, status codes, messages, payload shapes).
 */
@Controller('api/telegram')
export class TelegramApiController {
  constructor(private readonly prisma: PrismaService) {}

  // POST /api/telegram/verify
  @Post('verify')
  async verify(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: FastifyReply) {
    try {
      if (typeof body?.key !== 'string' || body.key.length === 0) {
        res.status(422);
        return errorEnvelope(422, 'Invalid data');
      }

      const setting = await this.prisma.setting.findUnique({
        where: { key: 'telegram_verification_key' },
      });
      const savedKey = setting?.value;

      if (!savedKey) {
        res.status(404);
        return errorEnvelope(404, 'Verification key not found. Please generate key first.');
      }

      if (body.key === savedKey) {
        res.status(200);
        return envelope({ valid: true, message: 'Key valid' });
      }

      res.status(401);
      return errorEnvelope(401, 'Invalid verification key');
    } catch (error) {
      res.status(500);
      return errorEnvelope(500, (error as Error).message);
    }
  }

  // POST /api/telegram/sync-chat-id
  @Post('sync-chat-id')
  async syncChatId(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: FastifyReply) {
    try {
      const errors = this.validateSync(body);
      if (Object.keys(errors).length > 0) {
        res.status(422);
        return errorEnvelope(422, 'Invalid data', errors);
      }

      const telegramUser = await this.prisma.telegramUser.upsert({
        where: { chatId: String(body.chat_id) },
        create: {
          chatId: String(body.chat_id),
          firstName: (body.first_name as string) ?? null,
          lastName: (body.last_name as string) ?? null,
          username: (body.username as string) ?? null,
          isActive: true,
          verifiedAt: new Date(),
        },
        update: {
          firstName: (body.first_name as string) ?? null,
          lastName: (body.last_name as string) ?? null,
          username: (body.username as string) ?? null,
          isActive: true,
          verifiedAt: new Date(),
        },
      });

      res.status(200);
      return envelope({
        telegram_user: serializeTelegramUser(telegramUser),
        message: 'Chat ID synced successfully',
      });
    } catch (error) {
      res.status(500);
      return errorEnvelope(500, (error as Error).message);
    }
  }

  // GET /api/telegram/users
  @Get('users')
  async getUsers(@Res({ passthrough: true }) res: FastifyReply) {
    try {
      const users = await this.prisma.telegramUser.findMany({
        where: { isActive: true },
        orderBy: { verifiedAt: 'desc' },
      });
      res.status(200);
      return envelope(users.map(serializeTelegramUser));
    } catch (error) {
      res.status(500);
      return errorEnvelope(500, (error as Error).message);
    }
  }

  /**
   * Reproduces the Laravel validator error bag for sync-chat-id:
   * `chat_id` required|string; first_name/last_name/username nullable|string.
   */
  private validateSync(body: Record<string, unknown>): Record<string, string[]> {
    const errors: Record<string, string[]> = {};

    const chatId = body?.chat_id;
    if (chatId === undefined || chatId === null || chatId === '') {
      errors.chat_id = ['The chat id field is required.'];
    } else if (typeof chatId !== 'string') {
      errors.chat_id = ['The chat id field must be a string.'];
    }

    for (const [field, label] of [
      ['first_name', 'first name'],
      ['last_name', 'last name'],
      ['username', 'username'],
    ] as const) {
      const value = body?.[field];
      if (value !== undefined && value !== null && typeof value !== 'string') {
        errors[field] = [`The ${label} field must be a string.`];
      }
    }

    return errors;
  }
}
