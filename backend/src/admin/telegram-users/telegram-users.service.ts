import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListQuery, PaginatedResult } from '../common/list-query';
import { laravelDate } from '../../common/serialize';

@Injectable()
export class TelegramUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ListQuery, isActive?: string): Promise<PaginatedResult<any>> {
    const where: Prisma.TelegramUserWhereInput = {};
    if (isActive === '1' || isActive === '0') {
      where.isActive = isActive === '1';
    }
    if (q.search) {
      where.OR = [
        { chatId: { contains: q.search, mode: 'insensitive' } },
        { firstName: { contains: q.search, mode: 'insensitive' } },
        { lastName: { contains: q.search, mode: 'insensitive' } },
        { username: { contains: q.search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.TelegramUserOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { verifiedAt: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.telegramUser.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
      }),
      this.prisma.telegramUser.count({ where }),
    ]);

    return {
      data: rows.map((u) => {
        const fullName = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
        return {
          id: u.id,
          chat_id: u.chatId,
          first_name: u.firstName,
          last_name: u.lastName,
          username: u.username,
          full_name: fullName,
          display_name: u.username ? `@${u.username}` : fullName || u.chatId,
          is_active: u.isActive,
          verified_at: laravelDate(u.verifiedAt),
          created_at: laravelDate(u.createdAt),
        };
      }),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async toggle(id: number) {
    const user = await this.prisma.telegramUser.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Telegram user not found');
    const updated = await this.prisma.telegramUser.update({
      where: { id },
      data: { isActive: !user.isActive },
    });
    return { id, is_active: updated.isActive };
  }

  async bulkSetActive(ids: number[], isActive: boolean) {
    const result = await this.prisma.telegramUser.updateMany({
      where: { id: { in: ids } },
      data: { isActive },
    });
    return { updated: result.count };
  }
}
