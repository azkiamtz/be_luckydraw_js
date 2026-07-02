import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { AuthService } from './auth.service';
import { AUTH_COOKIE, AuthUser } from './auth.types';

/** Verifies the JWT (from httpOnly cookie or Bearer header) and attaches req.user. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<FastifyRequest & { user?: AuthUser; cookies?: Record<string, string> }>();

    const token = this.extractToken(req);
    if (!token) {
      throw new UnauthorizedException('Unauthenticated.');
    }

    req.user = await this.auth.userFromToken(token);
    return true;
  }

  private extractToken(req: FastifyRequest & { cookies?: Record<string, string> }): string | null {
    const cookieToken = req.cookies?.[AUTH_COOKIE];
    if (cookieToken) return cookieToken;

    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice('Bearer '.length);
    }
    return null;
  }
}
