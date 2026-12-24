# VASTRA Architecture

## Overview

- **Frontend**: React 19 SPA with Vite 8, Tailwind CSS v4, Framer Motion, Recharts, and Lucide icons.
- **Backend**: Express 4 (`server.ts`) serving `/api/*`, SEO endpoints (`/robots.txt`, `/sitemap.xml`), and Vite middleware in development (static `dist/` in production).
- **Database**: Supabase PostgreSQL schema defined in `supabase/migrations/0001_vastra_schema.sql` with Row Level Security policies and indexes. When `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are unset, `server/store.ts` persists state atomically to `.data/vastra-store.json`.
- **Auth**: Zero Firebase dependencies. Customer passwords are hashed with salted `scrypt` (`server/auth.ts`). Signed HMAC-SHA256 bearer tokens are kept strictly in React memory (`src/lib/api.ts`). Admin access uses `ADMIN_PASSCODE` env var or a one-time first-run setup hash.

## Key API Endpoints

- `GET /api/health` — Runtime health and mode check
- `GET /api/products`, `GET /api/products/:slug` — Catalog & reviews
- `POST /api/coupons/validate` — Server-side coupon preview
- `POST /api/orders` — Authoritative pricing, stock check, idempotency, sandbox payment/COD order creation
- `POST /api/orders/track`, `POST /api/orders/request` — Email-verified tracking & return/cancel requests
- `POST /api/products/:productId/reviews` — Review submission
- `POST /api/alerts/back-in-stock`, `POST /api/newsletter`, `POST /api/support`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/account/me`, `PUT /api/account/profile`, `POST/DELETE /api/account/addresses`, `PUT /api/account/wishlist`, `DELETE /api/account`
- `GET /api/admin/status`, `POST /api/admin/claim`, `POST /api/admin/login`, `GET /api/admin/overview`, `POST /api/admin/products`, `PATCH /api/admin/products/:id/stock`, `DELETE /api/admin/products/:id`, `PATCH /api/admin/orders/:id`, `POST /api/admin/coupons`, `PATCH /api/admin/reviews/:id`, `PATCH /api/admin/support/:id`, `PATCH /api/admin/returns/:id`
