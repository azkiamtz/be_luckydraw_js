import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, VoucherStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../auth/auth.types';
import { ListQuery, PaginatedResult } from '../common/list-query';
import { testerdevRequiredUsernameWhere } from '../common/testerdev';
import { generateVoucherCode } from './voucher-code';

interface VoucherItem {
  code?: string;
  prize_id: number;
  username: string;
  expired_at: string;
  description: string;
}

export interface VoucherFilters {
  status?: string;
  is_claimed?: string;
  prize_id?: string;
}

@Injectable()
export class VouchersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ListQuery, filters: VoucherFilters, user: AuthUser): Promise<PaginatedResult<any>> {
    const where: Prisma.VoucherWhereInput = {
      ...testerdevRequiredUsernameWhere(user),
    };

    if (q.search) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        {
          OR: [
            { code: { contains: q.search, mode: 'insensitive' } },
            { username: { contains: q.search, mode: 'insensitive' } },
          ],
        },
      ];
    }
    if (filters.status && ['Active', 'Completed', 'Expired'].includes(filters.status)) {
      where.status = filters.status as VoucherStatus;
    }
    if (filters.is_claimed === '1' || filters.is_claimed === '0') {
      where.isClaimed = filters.is_claimed === '1';
    }
    if (filters.prize_id) {
      where.prizeId = parseInt(filters.prize_id, 10);
    }

    const orderBy: Prisma.VoucherOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { createdAt: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.voucher.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
        include: { prize: { select: { id: true, name: true } } },
      }),
      this.prisma.voucher.count({ where }),
    ]);

    return {
      data: rows.map((v) => ({
        id: v.id,
        code: v.code,
        username: v.username,
        prize_id: v.prizeId,
        prize: v.prize ? { id: v.prize.id, name: v.prize.name } : null,
        status: v.status,
        is_claimed: v.isClaimed,
        expired_at: v.expiredAt,
        description: v.description,
        created_at: v.createdAt,
        updated_at: v.updatedAt,
      })),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async meta() {
    const prizes = await this.prisma.prize.findMany({
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
    return { prizes, generatedCode: generateVoucherCode() };
  }

  generateCode() {
    return { code: generateVoucherCode() };
  }

  async create(body: {
    vouchers?: VoucherItem[];
    prize_id?: number;
    username?: string;
    expired_at?: string;
    description?: string;
    code?: string;
  }) {
    const items: VoucherItem[] =
      body.vouchers && body.vouchers.length > 0
        ? body.vouchers
        : [
            {
              code: body.code,
              prize_id: body.prize_id!,
              username: body.username!,
              expired_at: body.expired_at!,
              description: body.description!,
            },
          ];

    if (items.some((i) => !i.prize_id || !i.username || !i.expired_at || !i.description)) {
      throw new BadRequestException('Each voucher requires prize, username, expiry and description.');
    }

    for (const item of items) {
      await this.prisma.voucher.create({
        data: {
          code: item.code && item.code.length > 0 ? item.code : generateVoucherCode(),
          prizeId: item.prize_id,
          username: item.username,
          expiredAt: new Date(item.expired_at),
          description: item.description,
          status: 'Active',
          isClaimed: false,
        },
      });
    }

    return { created: items.length };
  }

  async update(
    id: number,
    body: {
      prize_id: number;
      code: string;
      username: string;
      status: VoucherStatus;
      is_claimed: boolean;
      expired_at: string;
      description: string;
    },
  ) {
    const voucher = await this.prisma.voucher.findUnique({ where: { id } });
    if (!voucher) throw new NotFoundException('Voucher not found');

    await this.prisma.voucher.update({
      where: { id },
      data: {
        prizeId: body.prize_id,
        code: body.code,
        username: body.username,
        status: body.status,
        isClaimed: !!body.is_claimed,
        expiredAt: new Date(body.expired_at),
        description: body.description,
      },
    });
    return { id };
  }

  async remove(id: number) {
    const voucher = await this.prisma.voucher.findUnique({ where: { id } });
    if (!voucher) throw new NotFoundException('Voucher not found');
    // Filament only exposes delete when status is Active.
    if (voucher.status !== 'Active') {
      throw new BadRequestException('Only Active vouchers can be deleted.');
    }
    await this.prisma.voucher.delete({ where: { id } });
    return { success: true };
  }

  async removeMany(ids: number[]) {
    const result = await this.prisma.voucher.deleteMany({
      where: { id: { in: ids }, status: 'Active' },
    });
    return { deleted: result.count };
  }
}
