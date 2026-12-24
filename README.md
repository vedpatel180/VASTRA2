# VASTRA

Contemporary luxury fashion e-commerce platform built with React 19, Vite, Tailwind CSS v4, Express, TypeScript, and a Supabase-ready PostgreSQL schema (replacing Firebase completely).

## Quick start

```bash
npm install
npm run dev      # Express API + Vite dev server on http://localhost:3000
npm run test     # Unit tests (node:test via tsx)
npm run build    # Production client bundle
npm run start    # Run server
```

## Connecting Supabase

1. Create a Supabase project and run `supabase/migrations/0001_vastra_schema.sql` in the SQL Editor.
2. Configure environment variables from `.env.example`:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Restart the server. When Supabase keys are unset, the server persists data locally in `.data/vastra-store.json` (gitignored) so the storefront, cart, checkout, accounts, and admin dashboard remain fully testable.

## Documentation

- `ARCHITECTURE.md` — System design, API surface, and Supabase schema overview
- `IMPLEMENTATION_PLAN.md` — Phased execution checklist
- `PROGRESS.md` — Completed work and remaining external integrations
- `DEPLOYMENT.md` — Staging/production deployment checklist
- `SECURITY.md` — Authentication, input validation, and security controls
- `AGENTS.md` — Repository conventions for engineers
