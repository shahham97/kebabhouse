# AGENTS.md — project index for AI agents

Production platform for an Australian kebab & takeaway shop: public ordering website, Till/POS hub, station kitchen screens, admin portal.
Full requirements: `MASTER_PROMPT.md` (source of truth). Decisions: `docs/DECISIONS.md`.

## Stack
Next.js (App Router, TS strict) on a **dedicated VPS** (persistent single-instance Node.js via PM2 + Nginx at `/var/www/aus_kebab`) · **self-hosted MySQL / MariaDB** on the same VPS via standard Prisma Client (`@prisma/client`, `provider = "mysql"`) · DB sessions · Stripe / PayPal · Resend + React Email · in-process SSE (`/api/realtime/stream`, optional Ably) · in-memory rate limiting (`src/lib/ratelimit.ts`) · Tailwind + shadcn/ui · Zod · Vitest · Playwright.
> Note: Legacy `vercel.json` and `isrgrootx1.pem` exist in the repo — **NOT Vercel** and **NOT TiDB Cloud**. Both app hosting and database run on the dedicated VPS.

## Commands (keep in sync with package.json)
- `pnpm dev` — local dev
- `pnpm typecheck && pnpm lint && pnpm test` — must pass before any commit
- `pnpm test:e2e` — Playwright
- `pnpm db:migrate` — standard Prisma MySQL migrations (`prisma migrate dev` locally; run `prisma migrate deploy` on the VPS against self-hosted MySQL/MariaDB)
- `pnpm db:seed` — stations, permissions, Super Admin, sample menu (marked as seed)
- `./deploy/deploy.sh` — VPS deployment on `/var/www/aus_kebab` (pull, install, `db:generate`, build, PM2 reload)

## Where things live
- `src/config/modules.ts` — admin tab registry (one entry per tab). `src/config/permissions.ts` — permission catalogue.
- `src/lib/action.ts` — `defineAction` (auth → permission → rate limit → zod → tx → audit). ALL mutations use it.
- `src/modules/<domain>/` — `schema.ts`, `actions.ts`, `queries.ts`, `service.ts`, `components/`.
- `src/modules/orders/state.ts` — order transition table. `src/modules/kitchen/` — station tickets.

## Always
- Treat every code, config, migration, and operational update as targeting the **dedicated VPS** (both the Next.js app via PM2 + Nginx at `/var/www/aus_kebab` and the self-hosted MySQL/MariaDB database).
- Read the matching skill in `.agents/skills/` before working in its area.
- Server decides prices, totals, stock, status, permissions. Money in integer cents.
- No hard deletes of business records. Ledgers are append-only. Idempotency via DB unique keys.
- Smallest correct change. Reuse before you write. Ask before adding a dependency.
- Stop at the gates defined in MASTER_PROMPT §19.

## Never
- Commit secrets or `.env*` files. Expose secrets to the client. Trust client totals.
- Assume Vercel serverless, Vercel Cron, or TiDB Cloud constraints (both app and DB run on a dedicated VPS). Poll the DB in a loop from the browser.
- Mark an order paid from a redirect. Write auth checks by hand inside actions.
