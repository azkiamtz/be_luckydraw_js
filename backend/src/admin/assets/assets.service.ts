import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { S3Service } from '../../storage/s3.service';
import { ListQuery, PaginatedResult } from '../common/list-query';

const MAX_ASSET_BYTES = 100 * 1024; // Filament maxSize(100) => 100 KB

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
  ) {}

  async list(q: ListQuery): Promise<PaginatedResult<any>> {
    const where: Prisma.AssetWhereInput = q.search
      ? { title: { contains: q.search, mode: 'insensitive' } }
      : {};
    const orderBy: Prisma.AssetOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { id: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.asset.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
      }),
      this.prisma.asset.count({ where }),
    ]);

    return {
      data: rows.map((a) => ({
        id: a.id,
        title: a.title,
        path: a.path,
        url: this.s3.urlFor(a.path),
        created_at: a.createdAt,
        updated_at: a.updatedAt,
      })),
      total,
      page: q.page,
      perPage: q.perPage,
    };
  }

  async create(title: string, file?: { buffer: Buffer; filename: string; mimetype: string }) {
    if (!title) throw new BadRequestException('Judul is required');
    if (!file) throw new BadRequestException('Asset image is required');
    this.validateImage(file);

    const path = await this.s3.upload(file.buffer, file.filename, file.mimetype);
    const asset = await this.prisma.asset.create({ data: { title, path } });
    return { id: asset.id };
  }

  async update(
    id: number,
    title: string,
    file?: { buffer: Buffer; filename: string; mimetype: string },
  ) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Asset not found');

    const data: Prisma.AssetUpdateInput = {};
    if (title !== undefined) data.title = title;

    if (file) {
      this.validateImage(file);
      const newPath = await this.s3.upload(file.buffer, file.filename, file.mimetype);
      data.path = newPath;
      // Delete old object once the new one is stored (mirrors Asset::updating).
      await this.s3.delete(asset.path);
    }

    await this.prisma.asset.update({ where: { id }, data });
    return { id };
  }

  /** Inline title edit (Filament TextInputColumn). */
  async updateTitle(id: number, title: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Asset not found');
    await this.prisma.asset.update({ where: { id }, data: { title } });
    return { id };
  }

  async remove(id: number) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Asset not found');
    await this.prisma.asset.delete({ where: { id } });
    await this.s3.delete(asset.path);
    return { success: true };
  }

  async removeMany(ids: number[]) {
    const assets = await this.prisma.asset.findMany({ where: { id: { in: ids } } });
    await this.prisma.asset.deleteMany({ where: { id: { in: ids } } });
    await Promise.all(assets.map((a) => this.s3.delete(a.path)));
    return { deleted: assets.length };
  }

  private validateImage(file: { buffer: Buffer; mimetype: string }) {
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('File must be an image.');
    }
    if (file.buffer.length > MAX_ASSET_BYTES) {
      throw new BadRequestException('Asset must not be larger than 100 KB.');
    }
  }
}
