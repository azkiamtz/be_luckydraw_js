import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import * as zlib from 'zlib';
import * as querystring from 'querystring';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const adapter = new FastifyAdapter({ bodyLimit: 30 * 1024 * 1024 });
  const fastify = adapter.getInstance();

  // JSON body parser with transparent gzip request support, reproducing the
  // Laravel GzipRequestMiddleware. On gzip failure a flag is set and the
  // contact/save controller returns the exact legacy 400 shape.
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (req: any, body: Buffer, done: (err: Error | null, value?: unknown) => void) => {
      try {
        let buf = body;
        const encoding = String(req.headers['content-encoding'] || '').toLowerCase();
        if (encoding === 'gzip') {
          try {
            buf = zlib.gunzipSync(body);
          } catch {
            req.gzipDecompressError = true;
            return done(null, {});
          }
        }
        if (!buf || buf.length === 0) {
          return done(null, {});
        }
        done(null, JSON.parse(buf.toString('utf8')));
      } catch {
        // Lenient: controllers perform their own validation (matches Laravel
        // which treats an unparseable body as empty input).
        done(null, {});
      }
    },
  );

  // application/x-www-form-urlencoded support (public API clients post form data,
  // just like the original Laravel API accepted both JSON and form-encoded bodies).
  fastify.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_req: any, body: string, done: (err: Error | null, value?: unknown) => void) => {
      try {
        done(null, body ? querystring.parse(body) : {});
      } catch {
        done(null, {});
      }
    },
  );

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bufferLogs: false,
    // We register our own gzip-aware JSON content-type parser above.
    bodyParser: false,
  });

  await app.register(fastifyCookie as any);
  await app.register(fastifyMultipart as any, {
    limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  });

  app.enableCors({ origin: true, credentials: true });

  const port = parseInt(process.env.PORT || '3000', 10);
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`Lucky Draw backend listening on http://localhost:${port}`);
}

void bootstrap();
