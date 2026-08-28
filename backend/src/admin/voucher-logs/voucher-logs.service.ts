import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ExcelService } from '../../excel/excel.service';
import { AuthUser } from '../../auth/auth.types';
import { ListQuery, PaginatedResult } from '../common/list-query';
import { testerdevUsernameWhere } from '../common/testerdev';
import { laravelDate } from '../../common/serialize';

interface DateRange {
  from?: string;
  to?: string;
}

@Injectable()
export class VoucherLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly excel: ExcelService,
  ) {}

  async list(q: ListQuery, range: DateRange, user: AuthUser): Promise<PaginatedResult<any>> {
    const { gte, lte } = this.boundaries(range);
    const where: Prisma.VoucherLogWhereInput = {
      claimAt: { gte, lte },
      ...testerdevUsernameWhere(user),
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

    const orderBy: Prisma.VoucherLogOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { claimAt: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.voucherLog.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
      }),
      this.prisma.voucherLog.count({ where }),
    ]);

    return {
      data: rows.map((l) => ({
        id: l.id,
        code: l.code,
        username: l.username,
        prize: l.prize,
        ip_address: l.ipAddress,
        agent: l.agent,
        claim_at: laravelDate(l.claimAt),
      })),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async exportExcel(range: DateRange, user: AuthUser): Promise<{ buffer: Buffer; filename: string }> {
    const { gte, lte } = this.boundaries(range);
    const buffer = await this.excel.generateVoucherLogsExport(gte, lte, user);
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
    return { buffer, filename: `voucher_logs_${stamp}.xlsx` };
  }

  private boundaries(range: DateRange): { gte: Date; lte: Date } {
    const now = new Date();
    const defaultFrom = new Date(now);
    defaultFrom.setMonth(defaultFrom.getMonth() - 1);

    const gte = range.from ? new Date(`${range.from}T00:00:00.000Z`) : defaultFrom;
    const lte = range.to ? new Date(`${range.to}T23:59:59.999Z`) : now;
    return { gte, lte };
  }
}
