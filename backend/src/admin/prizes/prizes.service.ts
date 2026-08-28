import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { S3Service } from '../../storage/s3.service';
import { RedisService } from '../../redis/redis.service';
import { ListQuery, PaginatedResult } from '../common/list-query';

interface PrizeItem {
  asset_id: number;
  name: string;
  color: string;
  is_zonk?: boolean;
}

@Injectable()
export class PrizesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly redis: RedisService,
  ) {}

  async list(q: ListQuery): Promise<PaginatedResult<any>> {
    const where: Prisma.PrizeWhereInput = q.search
      ? { name: { contains: q.search, mode: 'insensitive' } }
      : {};
    const orderBy: Prisma.PrizeOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { id: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.prize.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
        include: { asset: true },
      }),
      this.prisma.prize.count({ where }),
    ]);

    return {
      data: rows.map((p) => ({
        id: p.id,
        asset_id: p.assetId,
        name: p.name,
        color: p.color,
        image: p.image,
        is_zonk: p.isZonk,
        asset: p.asset
          ? { id: p.asset.id, title: p.asset.title, path: p.asset.path, url: this.s3.urlFor(p.asset.path) }
          : null,
        created_at: p.createdAt,
        updated_at: p.updatedAt,
      })),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async meta() {
    const assets = await this.prisma.asset.findMany({
      select: { id: true, title: true, path: true },
      orderBy: { id: 'asc' },
    });
    return {
      assets: assets.map((a) => ({ id: a.id, title: a.title, url: this.s3.urlFor(a.path) })),
    };
  }

  /** Bulk create from the repeater, or a single prize. Mirrors ManagePrizes. */
  async create(body: { prizes?: PrizeItem[]; asset_id?: number; name?: string; color?: string; is_zonk?: boolean }) {
    const items: PrizeItem[] =
      body.prizes && body.prizes.length > 0
        ? body.prizes
        : [{ asset_id: body.asset_id!, name: body.name!, color: body.color!, is_zonk: body.is_zonk }];

    if (items.some((i) => !i.asset_id || !i.name || !i.color)) {
      throw new BadRequestException('Each prize requires asset, name and color.');
    }

    const zonkEnabled = await this.isZonkFeatureEnabled();

    for (const item of items) {
      const image = await this.imageForAsset(item.asset_id);
      await this.prisma.prize.create({
        data: {
          assetId: item.asset_id,
          name: item.name,
          color: item.color,
          image,
          // Default false; only persist true when feature flag is ON
          isZonk: zonkEnabled ? Boolean(item.is_zonk) : false,
        },
      });
    }

    await this.redis.forget('prizes_list');
    return { created: items.length };
  }

  async update(id: number, body: PrizeItem) {
    const prize = await this.prisma.prize.findUnique({ where: { id } });
    if (!prize) throw new NotFoundException('Prize not found');

    const image = await this.imageForAsset(body.asset_id);
    const zonkEnabled = await this.isZonkFeatureEnabled();
    await this.prisma.prize.update({
      where: { id },
      data: {
        assetId: body.asset_id,
        name: body.name,
        color: body.color,
        image,
        isZonk: zonkEnabled ? Boolean(body.is_zonk) : false,
      },
    });

    await this.redis.forget('prizes_list');
    return { id };
  }

  async remove(id: number) {
    const prize = await this.prisma.prize.findUnique({ where: { id } });
    if (!prize) throw new NotFoundException('Prize not found');
    await this.prisma.prize.delete({ where: { id } });
    await this.redis.forget('prizes_list');
    return { success: true };
  }

  async removeMany(ids: number[]) {
    const result = await this.prisma.prize.deleteMany({ where: { id: { in: ids } } });
    await this.redis.forget('prizes_list');
    return { deleted: result.count };
  }

  /** Build the prize image URL from its asset using the configured CDN base. */
  private async imageForAsset(assetId: number): Promise<string | null> {
    const asset = await this.prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) throw new BadRequestException('Selected asset does not exist.');
    return this.s3.urlFor(asset.path);
  }

  private async isZonkFeatureEnabled(): Promise<boolean> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'zonk_enabled' } });
    return row?.value === 'true';
  }
}
