import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { ListQuery, PaginatedResult } from '../common/list-query';
import { DEV_ROLE, groupPermissions, isDevPermission } from '../permissions.constants';

const PROTECTED_EMAIL = 'admin@gmail.com';

export interface UserInput {
  name: string;
  email: string;
  password?: string;
  role_id?: number | null;
  permission_ids?: number[];
}

@Injectable()
export class UsersService {
  private readonly rounds: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.rounds = parseInt(config.get<string>('BCRYPT_ROUNDS') || '12', 10);
  }

  async list(q: ListQuery): Promise<PaginatedResult<any>> {
    // Show all users except developer-role accounts (admin@gmail.com is now visible).
    const where: Prisma.UserWhereInput = {
      roles: { none: { role: { name: DEV_ROLE } } },
    };
    if (q.search) {
      where.OR = [
        { name: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.UserOrderByWithRelationInput = q.sortField
      ? { [q.sortField]: q.sortDir }
      : { id: 'desc' };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.perPage,
        take: q.perPage,
        include: { _count: { select: { permissions: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);

    const data = rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      permissions_count: u._count.permissions,
      created_at: u.createdAt,
      updated_at: u.updatedAt,
    }));

    return { data, total, page: q.page, perPage: q.perPage };
  }

  async meta() {
    // Exclude the dev role and dev-only permissions from normal user management.
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        where: { name: { not: DEV_ROLE } },
        select: { id: true, name: true },
        orderBy: { id: 'asc' },
      }),
      this.prisma.permission.findMany({
        where: { NOT: { name: { startsWith: 'dev.' } } },
        select: { id: true, name: true },
        orderBy: { id: 'asc' },
      }),
    ]);
    return { roles, permissionGroups: groupPermissions(permissions) };
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: true, permissions: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role_id: user.roles[0]?.roleId ?? null,
      permission_ids: user.permissions.map((p) => p.permissionId),
    };
  }

  async create(input: UserInput) {
    if (!input.password) {
      throw new BadRequestException('Password is required');
    }
    await this.assertEmailUnique(input.email);

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        password: await bcrypt.hash(input.password, this.rounds),
      },
    });

    const cleanPerms = await this.guardDev(input.role_id, input.permission_ids);
    await this.syncRoleAndPermissions(user.id, input.role_id, cleanPerms);
    return { id: user.id };
  }

  /** Prevent normal admins from assigning the dev role or dev-only permissions. */
  private async guardDev(roleId?: number | null, permissionIds?: number[]): Promise<number[]> {
    if (roleId) {
      const role = await this.prisma.role.findUnique({
        where: { id: roleId },
        select: { name: true },
      });
      if (role?.name === DEV_ROLE) {
        throw new ForbiddenException('This role cannot be assigned.');
      }
    }
    const ids = permissionIds ?? [];
    if (ids.length === 0) return ids;
    const perms = await this.prisma.permission.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return perms.filter((p) => !isDevPermission(p.name)).map((p) => p.id);
  }

  async update(id: number, input: UserInput) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');
    await this.assertEmailUnique(input.email, id);

    const data: Prisma.UserUpdateInput = { name: input.name, email: input.email };
    if (input.password) {
      data.password = await bcrypt.hash(input.password, this.rounds);
    }
    await this.prisma.user.update({ where: { id }, data });
    const cleanPerms = await this.guardDev(input.role_id, input.permission_ids);
    await this.syncRoleAndPermissions(id, input.role_id, cleanPerms);
    return { id };
  }

  async remove(id: number, currentUserId: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.email === PROTECTED_EMAIL) {
      throw new ForbiddenException('The super admin account cannot be deleted.');
    }
    if (id === currentUserId) {
      throw new ForbiddenException('You cannot delete your own account.');
    }
    await this.prisma.user.delete({ where: { id } });
    return { success: true };
  }

  async removeMany(ids: number[], currentUserId: number) {
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } } });
    const deletable = users
      .filter((u) => u.email !== PROTECTED_EMAIL && u.id !== currentUserId)
      .map((u) => u.id);
    await this.prisma.user.deleteMany({ where: { id: { in: deletable } } });
    return { deleted: deletable.length };
  }

  private async assertEmailUnique(email: string, ignoreId?: number) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing && existing.id !== ignoreId) {
      throw new BadRequestException('The email has already been taken.');
    }
  }

  private async syncRoleAndPermissions(
    userId: number,
    roleId?: number | null,
    permissionIds?: number[],
  ) {
    await this.prisma.userRole.deleteMany({ where: { userId } });
    if (roleId) {
      await this.prisma.userRole.create({ data: { userId, roleId } });
    }

    await this.prisma.userPermission.deleteMany({ where: { userId } });
    const ids = Array.from(new Set(permissionIds ?? [])).filter((n) => Number.isFinite(n));
    if (ids.length > 0) {
      await this.prisma.userPermission.createMany({
        data: ids.map((permissionId) => ({ userId, permissionId })),
        skipDuplicates: true,
      });
    }
  }
}
