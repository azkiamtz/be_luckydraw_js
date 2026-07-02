# Lucky Draw Backend (NestJS + Prisma + PostgreSQL)

A migration of the original Laravel 12 + Filament 4 "Lucky Draw" backend to a Node.js stack:

- **backend/** — NestJS (Fastify) API + admin REST API + BullMQ workers + Prisma/PostgreSQL
- **frontend/** — Vite + React + Mantine admin panel (replicates the Filament panel feature-for-feature)

The public API under `/api` is a byte-for-byte reimplementation of the Laravel API (same envelope,
status codes, messages and payload shapes). The admin panel and background jobs replicate the
Filament panel and Laravel queue jobs, while still calling the existing external Node service
(`dlucky.linklunk.cloud`) for export delivery, the Telegram bot and base-domain sync.

## Quick start

```bash
# 1. Start infrastructure (PostgreSQL + Redis)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env            # then edit values
npm install
npx prisma migrate dev          # create schema
npm run seed                    # seed admin user, roles & permissions
npm run start:dev               # API + workers on http://localhost:3000

# 3. Frontend (admin panel)
cd ../frontend
npm install
npm run dev                     # panel on http://localhost:5173 (proxies /api & /admin-api)
```

Default admin login: `admin@gmail.com` / `123` (change immediately in production).

## Production build

```bash
cd frontend && npm install && npm run build   # emits ../backend/public
cd ../backend && npm install && npm run build
npx prisma migrate deploy && npm run seed
node dist/main.js                             # serves API + built panel from /admin
```

## Layout

| Path | Purpose |
| --- | --- |
| `backend/prisma/schema.prisma` | PostgreSQL schema (domain tables + RBAC) |
| `backend/src/public-api` | Public `/api/*` endpoints (identical responses) |
| `backend/src/admin` | Admin `/admin-api/*` endpoints (panel backend) |
| `backend/src/jobs` | BullMQ workers (contact upsert, voucher log, export, base domain) |
| `backend/src/common` | Laravel-compatible Crypt, response envelope, serializer, guards |
| `frontend/src/pages` | Panel pages (dashboard, users, assets, prizes, vouchers, contacts, logs, telegram) |
