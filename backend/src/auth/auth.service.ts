import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async validateCredentials(email: string, password: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('These credentials do not match our records.');
    }
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      throw new UnauthorizedException('These credentials do not match our records.');
    }
    return this.buildContext(user.id);
  }

  signToken(userId: number): string {
    return this.jwt.sign({ sub: userId });
  }

  async userFromToken(token: string): Promise<AuthUser> {
    let payload: { sub: number };
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException('Unauthenticated.');
    }
    return this.buildContext(payload.sub);
  }

  /** Resolve a user's effective permissions = direct permissions UNION role permissions. */
  async buildContext(userId: number): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        permissions: { include: { permission: true } },
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Unauthenticated.');
    }

    const permissions = new Set<string>();
    for (const up of user.permissions) {
      permissions.add(up.permission.name);
    }
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions) {
        permissions.add(rp.permission.name);
      }
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roles: user.roles.map((r) => r.role.name),
      permissions: Array.from(permissions),
    };
  }
}
