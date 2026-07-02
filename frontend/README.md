# Lucky Draw Admin Panel (React + Mantine)

A custom admin panel that replicates the original Filament panel feature-for-feature:
dashboard widgets + settings, users (roles + grouped permissions), assets (S3 upload + inline
title edit), prizes (repeater + color picker), vouchers (repeater + filters + auto code),
contacts (decrypted list + export modal + log modal), voucher logs (Excel export), and Telegram
users (activate/deactivate). Forced dark mode with the brand gradient and colors from the backend.

## Development

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api and /admin-api to backend :3000)
```

Make sure the backend is running on `:3000` first.

## Production build

```bash
npm run build      # type-checks, then emits into ../backend/public
```

The NestJS backend serves the build under `/admin` (client-side routing falls back to
`index.html`). Log in with the seeded `admin@gmail.com` / `123`.

## Stack

- React 18 + Vite, base path `/admin/`
- Mantine 7 (UI, forms, dates, dropzone, tiptap rich editor, notifications)
- mantine-datatable (server-side paginated tables)
- TanStack Query (data fetching), axios (cookie-authenticated), React Router

## Structure

```
src/pages/            Dashboard, Users, Assets, Prizes, Vouchers, Contacts, VoucherLogs, TelegramUsers, Login
src/components/       Layout (themed shell), RichTextField
src/auth/             AuthContext (JWT cookie session + can(permission))
src/api/client.ts     axios instance + list types
src/theme.ts          Brand color -> Mantine theme
src/brand.tsx         Brand config context (name, colors) from /admin-api/config
```
