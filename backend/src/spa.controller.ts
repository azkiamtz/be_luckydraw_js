import { Controller, Get, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { existsSync, readFileSync } from 'fs';
import { join, normalize, extname } from 'path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.mjs': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=UTF-8',
};

/**
 * Serves the built React admin SPA under /admin with client-side routing
 * fallback to index.html. Only used in production (when backend/public exists);
 * in development the panel runs on the Vite dev server.
 */
@Controller('admin')
export class SpaController {
  private readonly publicDir = join(process.cwd(), 'public');

  @Get()
  root(@Res() res: FastifyReply) {
    return this.sendIndex(res);
  }

  @Get('*')
  serve(@Req() req: FastifyRequest, @Res() res: FastifyReply) {
    const rel = (req.params as Record<string, string>)['*'] || '';
    const safe = normalize(rel).replace(/^(\.\.[/\\])+/, '');
    const filePath = join(this.publicDir, safe);

    if (extname(filePath) && existsSync(filePath) && filePath.startsWith(this.publicDir)) {
      const type = CONTENT_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
      // Hashed build assets are immutable -> cache aggressively; others no-cache.
      const isHashedAsset = safe.startsWith('assets/') || safe.includes('/assets/');
      res
        .header('Content-Type', type)
        .header('Cache-Control', isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache')
        .send(readFileSync(filePath));
      return;
    }

    return this.sendIndex(res);
  }

  private sendIndex(res: FastifyReply) {
    const indexPath = join(this.publicDir, 'index.html');
    if (!existsSync(indexPath)) {
      res
        .status(200)
        .header('Content-Type', 'text/html; charset=UTF-8')
        .send('<h1>Admin panel not built</h1><p>Run <code>npm run build</code> in the frontend.</p>');
      return;
    }
    res
      .header('Content-Type', 'text/html; charset=UTF-8')
      .header('Cache-Control', 'no-cache')
      .send(readFileSync(indexPath));
  }
}
