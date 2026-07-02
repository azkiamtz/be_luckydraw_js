import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveRealIp } from '../../common/ip';
import { VoucherLogPayload } from '../queue.constants';

/** Mirrors App\Jobs\VoucherLogJob: insert a voucher claim log row. */
@Injectable()
export class VoucherLogProcessor {
  constructor(private readonly prisma: PrismaService) {}

  async handle(payload: VoucherLogPayload): Promise<void> {
    const realIp = resolveRealIp(payload.ipHeaders);

    await this.prisma.voucherLog.create({
      data: {
        code: payload.voucherCode,
        username: payload.username,
        prize: payload.prizeName,
        ipAddress: realIp,
        agent: payload.userAgent,
        claimAt: new Date(),
      },
    });
  }
}
