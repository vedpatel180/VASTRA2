# AGENTS.md

- Brand name: **VASTRA** (never revert to Beau Rivage).
- Backend stack: Express (`server.ts`) + Supabase-ready PostgreSQL schema (`supabase/migrations/0001_vastra_schema.sql`). Do not re-add Firebase.
- Never import `.jpg` assets in `server.ts` or `server/*.ts`.
- Keep bearer tokens strictly in React memory (`src/lib/api.ts`), never `localStorage`.
- Run `npm test`, `npm run lint`, and `npm run build` after changes.
