# Security Controls

- **Zero Firebase / Hardcoded Credentials**: All secrets are sourced strictly from environment variables (`process.env`). `.env*` files are excluded via `.gitignore`.
- **Password Hashing & Sessions**: Customer and admin passwords use per-user 16-byte random salts with Node `crypto.scryptSync` and constant-time comparisons (`crypto.timingSafeEqual`). HMAC-SHA256 bearer tokens live in JS memory only (never `localStorage`).
- **One-Time Admin Bootstrap**: When `ADMIN_PASSCODE` is unset, `/api/admin/claim` allows setting a first-run admin password hash and immediately locks itself. Setting `ADMIN_PASSCODE` always overrides any claimed fallback.
- **Authoritative Commerce**: Subtotal, discount, shipping, tax, inventory checks, and idempotency keys are enforced strictly on the Express server.
- **Input Validation & Headers**: All request bodies are validated with `zod`. Responses include `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. Sensitive routes enforce in-memory rate limiting.
- **Database Safety**: Supabase schema enables Row Level Security (RLS) across user-owned tables and restricts public reads to active catalog items and approved reviews.
