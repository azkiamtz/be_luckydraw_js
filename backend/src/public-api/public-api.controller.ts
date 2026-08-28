import { Controller, Get, Post, Body, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { QueueService } from '../jobs/queue.service';
import { collectIpHeaders } from '../common/ip';
import { envelope, errorEnvelope } from '../common/serialize';

/**
 * Public API. Every response is a byte-for-byte reproduction of the original
 * Laravel ApiController (envelope shape, status codes, messages, field names).
 */
@Controller('api')
export class PublicApiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
    private readonly config: ConfigService,
  ) {}

  // GET /api/prizes
  @Get('prizes')
  async getPrizes(@Res({ passthrough: true }) res: FastifyReply) {
    try {
      const prizes = await this.redis.remember('prizes_list', 3600, async () => {
        const [rows, zonkFlag] = await Promise.all([
          this.prisma.prize.findMany({
            orderBy: { id: 'asc' },
            select: { name: true, color: true, image: true, isZonk: true },
          }),
          this.prisma.setting.findUnique({ where: { key: 'zonk_enabled' } }),
        ]);
        const zonkEnabled = zonkFlag?.value === 'true';
        return rows.map((p) => ({
          name: p.name,
          color: p.color,
          image: p.image,
          is_zonk: zonkEnabled ? p.isZonk : false,
        }));
      });
      res.status(200);
      return envelope(prizes);
    } catch (error) {
      res.status(500);
      return errorEnvelope(500, (error as Error).message);
    }
  }

  // POST /api/validate-voucher
  @Post('validate-voucher')
  async validateVoucher(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    try {
      const username = body?.username;
      const voucherCode = body?.voucher;

      if (!username || !voucherCode) {
        res.status(401);
        return errorEnvelope(401, 'Invalid Parameters Data');
      }

      const voucher = await this.prisma.voucher.findFirst({
        where: {
          username: String(username),
          code: String(voucherCode),
          status: 'Active',
          isClaimed: false,
        },
      });

      if (!voucher) {
        res.status(401);
        return errorEnvelope(401, 'Voucher telah digunakan');
      }

      // Reject expired vouchers (and mark them Expired).
      if (voucher.expiredAt && voucher.expiredAt.getTime() < Date.now()) {
        await this.prisma.voucher.update({
          where: { id: voucher.id },
          data: { status: 'Expired' },
        });
        res.status(401);
        return errorEnvelope(401, 'Voucher telah kedaluwarsa');
      }

      const checkPrize = await this.prisma.prize.findUnique({ where: { id: voucher.prizeId } });
      if (!checkPrize) {
        res.status(404);
        return errorEnvelope(404, 'Voucher tidak valid');
      }

      const prizeIds = (
        await this.prisma.prize.findMany({ orderBy: { id: 'asc' }, select: { id: true } })
      ).map((p) => p.id);

      const index = prizeIds.indexOf(voucher.prizeId);
      const checkQty: number | false = index === -1 ? false : index;

      await this.prisma.voucher.update({
        where: { id: voucher.id },
        data: { status: 'Completed', isClaimed: true },
      });

      const ipHeaders = collectIpHeaders(req);
      await this.queue.dispatchVoucherLog({
        voucherCode: voucher.code,
        username: voucher.username,
        prizeName: checkPrize.name,
        ipHeaders,
        userAgent: req.headers['user-agent'] || 'Unknown',
      });

      res.status(200);
      return envelope({ valid: true, checkQty, message: 'Ditemukan' });
    } catch (error) {
      res.status(401);
      return errorEnvelope(401, (error as Error).message);
    }
  }

  // GET /api/get-terms
  @Get('get-terms')
  async getTerms(@Res({ passthrough: true }) res: FastifyReply) {
    try {
      const settings = await this.prisma.setting.findMany({
        where: { key: { in: ['terms', 'zonk_text', 'zonk_enabled'] } },
      });
      const map = new Map(settings.map((s) => [s.key, s.value]));
      const zonkEnabled = map.get('zonk_enabled') === 'true';
      res.status(200);
      return envelope({
        terms: map.get('terms') ?? '',
        zonk_enabled: zonkEnabled,
        zonk_text: zonkEnabled
          ? (map.get('zonk_text') ?? '[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru')
          : '',
      });
    } catch (error) {
      res.status(500);
      return errorEnvelope(500, (error as Error).message);
    }
  }

  // POST /api/contact/save  (+ gzip request support)
  @Post('contact/save')
  async saveContact(
    @Body() body: Record<string, unknown>,
    @Req() req: FastifyRequest & { gzipDecompressError?: boolean },
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    // Mirrors GzipRequestMiddleware: fail before controller logic.
    if (req.gzipDecompressError) {
      res.status(400);
      return { success: false, message: 'Failed to decompress gzipped request' };
    }

    try {
      const contacts = body?.contacts;
      if (!Array.isArray(contacts)) {
        res.status(422);
        return errorEnvelope(422, 'Invalid data');
      }

      const ipHeaders = collectIpHeaders(req);
      await this.queue.dispatchContactUpsert({
        contacts: contacts as Array<{ phone: string; name?: string | null }>,
        ipHeaders,
      });

      res.status(200);
      return envelope([]);
    } catch (error) {
      res.status(401);
      return errorEnvelope(401, (error as Error).message);
    }
  }
}
