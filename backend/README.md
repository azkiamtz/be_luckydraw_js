# Lucky Draw Backend (NestJS + Prisma + PostgreSQL)

NestJS (Fastify) application that provides:

- **Public API** (`/api/*`) — a byte-for-byte reimplementation of the original Laravel API.
- **Admin API** (`/admin-api/*`) — backend for the React admin panel.
- **BullMQ workers** — contact upsert, voucher-log insert, contact export, base-domain sync.
- **SPA hosting** — serves the built React panel from `public/` under `/admin`.

## Setup

```bash
cp .env.example .env            # configure APP_KEY, DATABASE_URL, Redis, AWS, external service
npm install
npx prisma migrate dev          # apply schema
npm run seed                    # admin@gmail.com / 123, roles, permissions
npm run start:dev               # dev (watch) — API + workers on :3000
```

Requires PostgreSQL and Redis (see `../docker-compose.yml`).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run start:dev` | Watch mode (API + BullMQ workers) |
| `npm run build` / `npm run start:prod` | Production build / run |
| `npm run seed` | Seed admin user, roles, permissions |
| `npm run telegram:generate-key [-- --regenerate]` | Generate + sync Telegram verification key |
| `npx prisma studio` | Inspect the database |

## Public API parity notes

The public API intentionally reproduces the Laravel behaviour exactly, including quirks:

- Envelope `{ success, statusCode, message, data }` with the same casing.
- Indonesian messages (`"Voucher telah digunakan"`, `"Ditemukan"`, ...).
- `validate-voucher` returns `checkQty` as the 0-based index of the prize in the id-ordered
  list and does **not** check `expired_at` (kept as-is to preserve responses).
- Exception status-code quirks (`validate-voucher` / `contact/save` exceptions -> 401).
- `contact/save` accepts optional `Content-Encoding: gzip` and returns
  `{ success:false, message:"Failed to decompress gzipped request" }` (400) on failure.
- Datetimes serialize as ISO-8601 UTC with 6 microsecond digits (`...000000Z`).
- `contacts.phone` uses Laravel-compatible `Crypt` (AES-256-CBC + `APP_KEY`); `phone_hash` = SHA-256.

## Performance

- Fastify adapter, Prisma connection pooling, PostgreSQL indexes on all filtered columns.
- Redis cache for `prizes_list` (TTL 3600s), invalidated on prize create/update/delete.
- `contact/save` and voucher-log writes are async (BullMQ) so responses return immediately.

Response gzip is expected to be handled by the reverse proxy (nginx) in production, matching the
original deployment.

## Structure

```
prisma/schema.prisma      PostgreSQL schema + RBAC
prisma/seed.ts            Seeder
src/public-api/           /api/* controllers (identical responses)
src/admin/                /admin-api/* resources
src/auth/                 JWT cookie auth + permission guard
src/jobs/                 BullMQ queue + processors
src/common/               Crypt, serializer, ip, datetime helpers
src/storage/              S3 asset service
src/external/             External Node service client (dlucky.linklunk.cloud)
src/excel/                Contact + voucher-log Excel generation
```
